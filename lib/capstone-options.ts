interface TelegramInlineButton {
  text: string;
  callback_data: string;
}

export interface TelegramInlineKeyboardMarkup {
  inline_keyboard: TelegramInlineButton[][];
}

export interface OptionItem {
  label: string;
  value: string;
}

export const INDUSTRIES: OptionItem[] = [
  { label: "Random", value: "Random" },
  { label: "Healthcare", value: "Healthcare" },
  { label: "Education", value: "Education" },
  { label: "Agriculture", value: "Agriculture" },
  { label: "Finance", value: "Finance" },
  { label: "Retail", value: "Retail" },
  { label: "Manufacturing", value: "Manufacturing" },
  { label: "Transportation", value: "Transportation" },
  { label: "Energy", value: "Energy" },
  { label: "Entertainment", value: "Entertainment" },
  { label: "Government", value: "Government" },
  { label: "Environment", value: "Environment / Sustainability" },
  { label: "Disaster Response", value: "Disaster Response / Public Safety" },
  { label: "Tourism", value: "Tourism & Hospitality" },
  { label: "Logistics", value: "Logistics / Supply Chain" },
];

export const PROJECT_TYPES: OptionItem[] = [
  { label: "Random", value: "Random" },
  { label: "Mobile App", value: "Mobile App" },
  { label: "Web App", value: "Web App" },
  { label: "Web + Mobile", value: "Web + Mobile System" },
  { label: "Desktop App", value: "Desktop App" },
  { label: "IoT App", value: "IoT App" },
  { label: "AI App", value: "AI App" },
  { label: "Data App", value: "Data App" },
  { label: "Game / Gamified", value: "Game / Gamified App" },
  { label: "Chatbot / Bot", value: "Chatbot / Automation" },
  { label: "AR / VR App", value: "AR / VR App" },
];

export const TECH_STACKS: OptionItem[] = [
  { label: "Random", value: "Random" },
  { label: "Python / Django", value: "Python / Django" },
  { label: "Python / Flask", value: "Python / Flask" },
  { label: "Python / FastAPI", value: "Python / FastAPI" },
  { label: "JS / Node.js", value: "JavaScript / Node.js" },
  { label: "React / Next.js", value: "React / Next.js" },
  { label: "PHP / Laravel", value: "PHP / Laravel" },
  { label: "Java / Spring", value: "Java / Spring" },
  { label: "C# / .NET", value: "C# / .NET" },
  { label: "Flutter", value: "Mobile (Flutter)" },
  { label: "React Native", value: "Mobile (React Native)" },
  { label: "AI / ML (Python)", value: "AI / ML (Python)" },
  { label: "Arduino / ESP32", value: "Arduino / ESP32 (IoT)" },
  { label: "Unity / C#", value: "Unity / C# (Game / AR)" },
  { label: "Custom...", value: "Custom" },
];

export function getOptionValue(
  list: OptionItem[],
  index: number,
  fallback = "Random"
): string {
  if (!Number.isInteger(index) || index < 0 || index >= list.length) {
    return fallback;
  }
  return list[index].value;
}

/**
 * Builds a 2-column inline keyboard with the first option ("Random") full-width at the top,
 * and an optional bottom row (e.g. Back button).
 */
function buildTwoColumnKeyboard(
  options: OptionItem[],
  buildCallbackData: (index: number) => string,
  extraBottomRow?: TelegramInlineButton[]
): TelegramInlineKeyboardMarkup {
  const rows: TelegramInlineButton[][] = [];

  if (options.length > 0) {
    rows.push([
      {
        text: options[0].label,
        callback_data: buildCallbackData(0),
      },
    ]);
  }

  for (let i = 1; i < options.length; i += 2) {
    const row: TelegramInlineButton[] = [
      {
        text: options[i].label,
        callback_data: buildCallbackData(i),
      },
    ];
    if (i + 1 < options.length) {
      row.push({
        text: options[i + 1].label,
        callback_data: buildCallbackData(i + 1),
      });
    }
    rows.push(row);
  }

  if (extraBottomRow && extraBottomRow.length > 0) {
    rows.push(extraBottomRow);
  }

  return { inline_keyboard: rows };
}

export function createIndustryKeyboard(): TelegramInlineKeyboardMarkup {
  return buildTwoColumnKeyboard(INDUSTRIES, (indIdx) => `i:${indIdx}`);
}

export function createProjectTypeKeyboard(
  indIdx: number
): TelegramInlineKeyboardMarkup {
  return buildTwoColumnKeyboard(
    PROJECT_TYPES,
    (typeIdx) => `p:${indIdx}:${typeIdx}`,
    [{ text: "Back to Industry", callback_data: "b:i" }]
  );
}

export function createTechStackKeyboard(
  indIdx: number,
  typeIdx: number
): TelegramInlineKeyboardMarkup {
  return buildTwoColumnKeyboard(
    TECH_STACKS,
    (techIdx) => `t:${indIdx}:${typeIdx}:${techIdx}`,
    [{ text: "Back to Project Type", callback_data: `b:p:${indIdx}` }]
  );
}

/**
 * Post-generation action keyboard.
 * Keeps callback_data <= 64 bytes even for custom tech stacks.
 */
export function createIdeaActionsKeyboard(
  indIdx: number,
  typeIdx: number,
  techIdx: number,
  customTech?: string,
  ideaId?: number
): TelegramInlineKeyboardMarkup {
  let regenerateData = `r:${indIdx}:${typeIdx}:${techIdx}`;

  if (customTech) {
    const prefix = `rc:${indIdx}:${typeIdx}:`;
    const maxBytes = 64 - Buffer.byteLength(prefix, "utf8");
    const safeCustom = truncateUtf8(customTech, maxBytes);
    regenerateData = `${prefix}${safeCustom}`;
  }

  const saveData = ideaId && ideaId > 0 ? `sv:${ideaId}` : "sv:0";

  return {
    inline_keyboard: [
      [
        { text: "Regenerate", callback_data: regenerateData },
        { text: "Start Over", callback_data: "s" },
      ],
      [
        { text: "Expand Proposal", callback_data: "x" },
        { text: "Architecture & DB", callback_data: "a" },
      ],
      [
        { text: "Refine Idea", callback_data: "f" },
        { text: "Save Idea", callback_data: saveData },
      ],
      [{ text: "Export as .md", callback_data: "e" }],
    ],
  };
}

export function createSavedIdeasKeyboard(
  items: Array<{ id: number; title: string }>
): TelegramInlineKeyboardMarkup {
  const rows: TelegramInlineButton[][] = items.map((item) => {
    const label =
      item.title.length > 42 ? `${item.title.slice(0, 39)}...` : item.title;
    return [{ text: label, callback_data: `vs:${item.id}` }];
  });

  rows.push([{ text: "Start Over", callback_data: "s" }]);
  return { inline_keyboard: rows };
}

export function createSavedIdeaViewKeyboard(
  ideaId: number
): TelegramInlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: "Expand Proposal", callback_data: "x" },
        { text: "Architecture & DB", callback_data: "a" },
      ],
      [
        { text: "Refine Idea", callback_data: "f" },
        { text: "Export as .md", callback_data: "e" },
      ],
      [
        { text: "Remove Saved", callback_data: `ds:${ideaId}` },
        { text: "Back to Saved", callback_data: "ls" },
      ],
    ],
  };
}

export function createExportKeyboard(): TelegramInlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: "Export as .md", callback_data: "e" },
        { text: "Start Over", callback_data: "s" },
      ],
    ],
  };
}

function truncateUtf8(str: string, maxBytes: number): string {
  if (maxBytes <= 0) return "";
  let result = "";
  let bytes = 0;
  for (const ch of str) {
    const chBytes = Buffer.byteLength(ch, "utf8");
    if (bytes + chBytes > maxBytes) break;
    result += ch;
    bytes += chBytes;
  }
  return result;
}
