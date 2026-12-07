import type {
  TelegramChat,
  TelegramEntity,
  TelegramMessage,
  TelegramPoll,
  TelegramUser,
} from "./telegram.ts";
import { addressedEntities, addressedText } from "./telegram.ts";

/** The largest rendered request a single Telegram message may produce. */
export const MESSAGE_TEXT_LIMIT = 12_000;

function label(user: TelegramUser | undefined): string | undefined {
  if (!user) return;
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
  if (name && user.username) return `${name} (@${user.username})`;
  if (name) return name;
  if (user.username) return `@${user.username}`;
  return `user ${user.id}`;
}

function chatLabel(chat: TelegramChat | undefined): string | undefined {
  if (!chat) return;
  if (chat.title && chat.username) return `${chat.title} (@${chat.username})`;
  if (chat.title) return chat.title;
  if (chat.username) return `@${chat.username}`;
  return `chat ${chat.id}`;
}

/** Keeps the URL of linked text, which is invisible in the plain message. */
export function renderText(
  text: string,
  entities: TelegramEntity[] | undefined,
): string {
  const links = (entities ?? [])
    .filter(
      (entity) =>
        entity.type === "text_link" &&
        entity.url &&
        entity.url !==
          text.slice(entity.offset, entity.offset + entity.length),
    )
    .sort((left, right) => left.offset - right.offset);
  let output = text,
    shift = 0;
  for (const entity of links) {
    const visible = text.slice(entity.offset, entity.offset + entity.length);
    if (!visible.trim() || visible.includes(entity.url!)) continue;
    const suffix = ` (${entity.url})`;
    const at = entity.offset + entity.length + shift;
    output = output.slice(0, at) + suffix + output.slice(at);
    shift += suffix.length;
  }
  return output;
}

/** Where Telegram says a forwarded message originally came from. */
export function forwardOrigin(message: TelegramMessage): string | undefined {
  const origin = message.forward_origin;
  if (origin) {
    if (origin.type === "user" && origin.sender_user)
      return `Forwarded from ${label(origin.sender_user)}`;
    if (origin.type === "hidden_user")
      return `Forwarded from ${origin.sender_user_name ?? "a hidden user"}`;
    const chat = chatLabel(origin.chat ?? origin.sender_chat);
    const signature = origin.author_signature
      ? ` · ${origin.author_signature}`
      : "";
    return `Forwarded from ${chat ?? "a chat"}${signature}`;
  }
  // Installations still receiving the pre-7.0 forward fields.
  if (message.forward_from)
    return `Forwarded from ${label(message.forward_from)}`;
  if (message.forward_from_chat) {
    const signature = message.forward_from_chat.title
      ? ""
      : message.forward_sender_name
        ? ` · ${message.forward_sender_name}`
        : "";
    return `Forwarded from ${chatLabel(message.forward_from_chat)}${signature}`;
  }
  if (message.forward_sender_name)
    return `Forwarded from ${message.forward_sender_name}`;
}

function seconds(value: number | undefined): string {
  if (value === undefined) return "";
  const minutes = Math.floor(value / 60);
  return ` ${minutes}:${String(value % 60).padStart(2, "0")}`;
}

function size(width?: number, height?: number): string {
  return width && height ? ` ${width}×${height}` : "";
}

function mediaLabel(message: TelegramMessage): string | undefined {
  const { paid_media, animation, video_note, video, voice, audio, document } =
    message;
  if (paid_media)
    return `[Paid media${
      paid_media.star_count ? ` · ${paid_media.star_count} Stars` : ""
    }]`;
  if (animation)
    return `[Animation${size(animation.width, animation.height)}${seconds(animation.duration)}]`;
  if (video_note)
    return `[Video message${seconds(video_note.duration)}${video_note.length ? ` ${video_note.length}px` : ""}]`;
  if (video)
    return `[Video${size(video.width, video.height)}${seconds(video.duration)}]`;
  if (voice) return `[Voice message${seconds(voice.duration)}]`;
  if (audio) {
    const details = [audio.title, audio.performer].filter(Boolean).join(" · ");
    return `[Audio${details ? ` ${details}` : ""}${seconds(audio.duration)}]`;
  }
  if (document) {
    const details = [document.file_name, document.mime_type]
      .filter(Boolean)
      .join(" · ");
    return `[Document${details ? ` ${details}` : ""}]`;
  }
  if (message.photo?.length) {
    const largest = message.photo.reduce((left, right) =>
      left.width * left.height >= right.width * right.height ? left : right,
    );
    return `[Photo${size(largest.width, largest.height)}]`;
  }
  if (message.sticker) {
    const details = [
      message.sticker.emoji,
      message.sticker.is_video
        ? "video sticker"
        : message.sticker.is_animated
          ? "animated sticker"
          : "sticker",
    ]
      .filter(Boolean)
      .join(" · ");
    return `[${details}]`;
  }
  if (message.widget) return "[Widget]";
  if (message.rich_message) return "[Rich message]";
}

function pollContent(poll: TelegramPoll): string {
  const kind =
    poll.type === "quiz"
      ? "quiz"
      : poll.allows_multiple_answers
        ? "poll, multiple answers"
        : "poll";
  const facts = [
    kind,
    poll.is_anonymous === false ? "not anonymous" : "",
    poll.is_closed ? "closed" : "",
    poll.total_voter_count !== undefined
      ? `${poll.total_voter_count} votes`
      : "",
  ].filter(Boolean);
  const lines = [`Poll (${facts.join(", ")}): ${poll.question}`];
  poll.options.forEach((option, index) =>
    lines.push(`${index + 1}. ${option.text}`),
  );
  const correct =
    poll.correct_option_ids ??
    (poll.correct_option_id !== undefined ? [poll.correct_option_id] : []);
  if (correct.length) {
    const answers = correct
      .filter((index) => index >= 0 && index < poll.options.length)
      .map((index) => `${index + 1}. ${poll.options[index].text}`);
    if (answers.length) lines.push(`Correct answer: ${answers.join(", ")}`);
  }
  if (poll.explanation) lines.push(`Explanation: ${poll.explanation}`);
  if (poll.description) lines.push(`Description: ${poll.description}`);
  return lines.join("\n");
}

function structuredContent(message: TelegramMessage): string | undefined {
  if (message.poll) return pollContent(message.poll);
  if (message.contact) {
    const name = [message.contact.first_name, message.contact.last_name]
      .filter(Boolean)
      .join(" ");
    const details = [
      message.contact.phone_number,
      message.contact.user_id !== undefined
        ? `Telegram user ${message.contact.user_id}`
        : "",
    ].filter(Boolean);
    return `Contact card: ${name || "Unnamed contact"} · ${details.join(" · ")}`;
  }
  if (message.dice)
    return `Dice: ${message.dice.emoji} rolled ${message.dice.value}`;
  if (message.venue)
    return `Venue: ${message.venue.title} · ${message.venue.address} · ${message.venue.location.latitude}, ${message.venue.location.longitude}`;
  if (message.location)
    return `Location: ${message.location.latitude}, ${message.location.longitude}${
      message.location.live_period ? " (live)" : ""
    }`;
  if (message.game) {
    const description = message.game.description
      ? `\n${message.game.description}`
      : "";
    return `Game card: ${message.game.title}${description}`;
  }
  if (message.checklist) {
    const tasks = message.checklist.tasks.map(
      (task) =>
        `- [${task.completion_date || task.completed_by_user ? "x" : " "}] ${task.text}`,
    );
    return [`Checklist: ${message.checklist.title}`, ...tasks].join("\n");
  }
  if (message.invoice)
    return `Invoice: ${message.invoice.title} · ${message.invoice.description} · ${message.invoice.total_amount} ${message.invoice.currency}`;
  if (message.giveaway || message.giveaway_winners) {
    const giveaway = message.giveaway ?? message.giveaway_winners!;
    const details = [
      giveaway.prize_description,
      giveaway.prize_star_count ? `${giveaway.prize_star_count} Stars` : "",
      giveaway.premium_subscription_month_count
        ? `${giveaway.premium_subscription_month_count} months of Premium`
        : "",
      giveaway.winner_count ? `${giveaway.winner_count} winners` : "",
    ].filter(Boolean);
    return `Giveaway: ${details.join(" · ") || "no details"}`;
  }
  if (message.story) {
    const chat = chatLabel(message.story.chat ?? message.chat);
    return `Story from ${chat ?? "a chat"}`;
  }
}

/**
 * A readable request for the agent. Telegram delivers polls, quizzes, contact
 * and game cards, checklists and media captions outside `text`; rendering them
 * here keeps those messages from being dropped. Service messages that carry no
 * participant content return `undefined`.
 */
export function messageContent(message: TelegramMessage): string | undefined {
  const text = addressedText(message);
  const body = text ? renderText(text, addressedEntities(message)) : "";
  const sections = [
    forwardOrigin(message),
    body.trim(),
    mediaLabel(message),
    structuredContent(message),
  ].filter((section): section is string => !!section);
  const content = sections.join("\n\n").trim();
  return content || undefined;
}
