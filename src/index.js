import dotenv from "dotenv";
import { Telegraf } from "telegraf";
import { generateDesign, generateDesignImage } from "./openaiClient.js";
import { getPrintTypeKeys, getPrintTypeOptions, quoteBusinessCardPrint } from "./pricing.js";

dotenv.config();

const token = process.env.TELEGRAM_BOT_TOKEN;
const openaiKey = process.env.OPENAI_API_KEY;

if (!token) {
  throw new Error("Missing TELEGRAM_BOT_TOKEN in environment.");
}

if (!openaiKey) {
  throw new Error("Missing OPENAI_API_KEY in environment.");
}

const bot = new Telegraf(token);
const session = new Map();
const printTypeKeys = getPrintTypeKeys();
const MAX_RECENT_MESSAGES = 6;

const isDnsError = (error) => {
  return error?.code === "ENOTFOUND" || error?.errno === "ENOTFOUND";
};

const isTelegramConflictError = (error) => {
  return error?.response?.error_code === 409;
};

const logOperationalError = (label, error) => {
  if (isTelegramConflictError(error)) {
    console.error(`${label}: Telegram 409 conflict. Another bot instance is already running. Stop other instance(s) and retry.`);
    return;
  }

  if (isDnsError(error)) {
    console.error(`${label}: DNS lookup failed (ENOTFOUND). Check internet/DNS, proxy, or firewall settings.`);
    return;
  }

  console.error(label, error);
};

const getUserState = (userId) => {
  if (!session.has(userId)) {
    session.set(userId, {
      lastDesign: null,
      mode: null,
      recentMessages: [],
      lastQuoteType: null,
      lastQuoteQuantity: null
    });
  }

  return session.get(userId);
};

const rememberMessage = (state, userMessage) => {
  state.recentMessages.push(userMessage);
  if (state.recentMessages.length > MAX_RECENT_MESSAGES) {
    state.recentMessages = state.recentMessages.slice(-MAX_RECENT_MESSAGES);
  }
};

const getRecentContextText = (state) => {
  return state.recentMessages
    .slice(-4)
    .map((message, index) => `${index + 1}. ${message}`)
    .join("\n");
};

const helpText = [
  "Business Card AI Bot",
  "",
  "Chat naturally with me. Examples:",
  "- 'Design a modern black-gold card for my cafe'",
  "- 'Make logo bigger and use blue accents'",
  "- 'How much for matte 500 cards?'",
  "",
  "Optional commands:",
  "/types - Show print types",
  "/show - Show internal design spec",
  "/help - Show this help"
].join("\n");

const detectQuoteIntent = (text) => {
  const normalized = text.toLowerCase();
  const hasPricingKeyword = /price|pricing|quote|cost|subtotal|print/.test(normalized);
  const type = printTypeKeys.find((item) => normalized.includes(item));
  const qtyMatch = normalized.match(/\b(\d{1,6})\b/);
  const quantity = qtyMatch?.[1];

  return {
    isQuoteIntent: Boolean(hasPricingKeyword || (type && quantity)),
    type,
    quantity
  };
};

const inferQuoteFromContext = (state, text) => {
  const direct = detectQuoteIntent(text);
  const inferredType = direct.type || state.lastQuoteType;
  const inferredQuantity = direct.quantity || state.lastQuoteQuantity;

  return {
    isQuoteIntent: direct.isQuoteIntent,
    type: inferredType,
    quantity: inferredQuantity
  };
};

const sendDesignPreview = async (ctx, caption, brief, designText) => {
  const imageBuffer = await generateDesignImage({ brief, designText });
  await ctx.replyWithPhoto(
    { source: imageBuffer },
    { caption }
  );
};

bot.start(async (ctx) => {
  await ctx.reply(helpText);
});

bot.help(async (ctx) => {
  await ctx.reply(helpText);
});

bot.command("types", async (ctx) => {
  await ctx.reply(`Available print types:\n${getPrintTypeOptions()}`);
});

bot.command("show", async (ctx) => {
  const userId = ctx.from.id;
  const state = getUserState(userId);

  if (!state.lastDesign) {
    await ctx.reply("No design yet. Use /design <brief> to generate your first version.");
    return;
  }

  await ctx.reply(`Latest design:\n\n${state.lastDesign}`);
});

bot.on("text", async (ctx) => {
  const userId = ctx.from.id;
  const state = getUserState(userId);
  const userMessage = ctx.message.text.trim();

  if (!userMessage) {
    await ctx.reply("Please send a message with what you want to design or print.");
    return;
  }

  if (/^\/help$/i.test(userMessage)) {
    await ctx.reply(helpText);
    return;
  }

  if (/^\/types$/i.test(userMessage)) {
    await ctx.reply(`Available print types:\n${getPrintTypeOptions()}`);
    return;
  }

  if (/^\/show$/i.test(userMessage)) {
    if (!state.lastDesign) {
      await ctx.reply("No saved internal design spec yet. Ask me to design a card first.");
      return;
    }
    await ctx.reply(`Latest design spec:\n\n${state.lastDesign}`);
    return;
  }

  const quoteIntent = inferQuoteFromContext(state, userMessage);

  if (quoteIntent.isQuoteIntent) {
    if (!quoteIntent.type || !quoteIntent.quantity) {
      await ctx.reply(
        [
          "I can prepare the print subtotal.",
          `Please include print type and quantity. Types: ${printTypeKeys.join(", ")}`,
          "Example: matte 500"
        ].join("\n")
      );
      return;
    }

    const quote = quoteBusinessCardPrint({
      printType: quoteIntent.type,
      quantity: quoteIntent.quantity
    });

    if (!quote.ok) {
      await ctx.reply(quote.message);
      return;
    }

    const message = [
      "Print Price List",
      `Type: ${quote.printType}`,
      `Unit Price: $${quote.unitPrice.toFixed(2)}`,
      `Quantity: ${quote.quantity}`,
      `Subtotal: $${quote.subtotal.toFixed(2)}`
    ].join("\n");

    state.lastQuoteType = quoteIntent.type;
    state.lastQuoteQuantity = quoteIntent.quantity;
    rememberMessage(state, userMessage);

    await ctx.reply(message);
    return;
  }

  try {
    const recentContext = getRecentContextText(state);

    if (!state.lastDesign) {
      await ctx.reply("Great, I am designing your first preview...");
      const designBrief = recentContext
        ? `Current request: ${userMessage}\nRecent user context:\n${recentContext}`
        : userMessage;

      const design = await generateDesign({ brief: designBrief, previousDesign: null });
      state.lastDesign = design;
      state.mode = "design";
      rememberMessage(state, userMessage);
      await sendDesignPreview(ctx, "Business card mockup preview", userMessage, design);
      return;
    }

    await ctx.reply("Got it. Updating your preview...");
    const updateBrief = [
      `Update the design with these requested edits: ${userMessage}`,
      recentContext ? `Recent user context:\n${recentContext}` : ""
    ]
      .filter(Boolean)
      .join("\n");

    const revised = await generateDesign({
      brief: updateBrief,
      previousDesign: state.lastDesign
    });
    state.lastDesign = revised;
    state.mode = "edit";
    rememberMessage(state, userMessage);
    await sendDesignPreview(ctx, "Updated business card mockup", userMessage, revised);
  } catch (error) {
    logOperationalError("Natural chat handling error", error);
    await ctx.reply("I could not complete that request right now. Please try again.");
  }
});

bot.catch((error) => {
  logOperationalError("Telegram bot middleware error", error);
});

process.on("unhandledRejection", (reason) => {
  logOperationalError("Unhandled promise rejection", reason);
});

process.on("uncaughtException", (error) => {
  logOperationalError("Uncaught exception", error);
  process.exitCode = 1;
});

const startBot = async () => {
  try {
    await bot.launch();
    console.log("Telegram AI Designer bot is running...");
  } catch (error) {
    logOperationalError("Failed to start Telegram bot", error);
    process.exitCode = 1;
  }
};

startBot();

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
