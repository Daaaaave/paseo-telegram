export interface TelegramUser {
  id: number;
  is_bot?: boolean;
  username?: string;
  first_name?: string;
  last_name?: string;
}
export interface TelegramChat {
  id: number;
  type: string;
  title?: string;
  username?: string;
}
/** Telegram entity offsets are UTF-16, as JavaScript string indices are. */
export interface TelegramEntity {
  type: string;
  offset: number;
  length: number;
  user?: TelegramUser;
  url?: string;
}
export interface TelegramPollOption {
  text: string;
  voter_count?: number;
}
export interface TelegramPoll {
  question: string;
  options: TelegramPollOption[];
  type?: string;
  is_anonymous?: boolean;
  is_closed?: boolean;
  total_voter_count?: number;
  allows_multiple_answers?: boolean;
  correct_option_id?: number;
  correct_option_ids?: number[];
  explanation?: string;
  description?: string;
}
export interface TelegramContact {
  phone_number: string;
  first_name: string;
  last_name?: string;
  user_id?: number;
}
export interface TelegramLocation {
  latitude: number;
  longitude: number;
  live_period?: number;
}
export interface TelegramVenue {
  location: TelegramLocation;
  title: string;
  address: string;
}
export interface TelegramDice {
  emoji: string;
  value: number;
}
export interface TelegramGame {
  title: string;
  description: string;
  text?: string;
}
export interface TelegramChecklistTask {
  id: number;
  text: string;
  completed_by_user?: TelegramUser;
  completion_date?: number;
}
export interface TelegramChecklist {
  title: string;
  tasks: TelegramChecklistTask[];
}
export interface TelegramDocument {
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}
export interface TelegramPhotoSize {
  width: number;
  height: number;
}
export interface TelegramAnimation {
  duration?: number;
  width?: number;
  height?: number;
}
export interface TelegramAudio {
  duration?: number;
  performer?: string;
  title?: string;
  file_name?: string;
}
export interface TelegramVideo {
  duration?: number;
  width?: number;
  height?: number;
  file_name?: string;
}
export interface TelegramVideoNote {
  duration?: number;
  length?: number;
}
export interface TelegramVoice {
  duration?: number;
}
export interface TelegramSticker {
  emoji?: string;
  set_name?: string;
  is_animated?: boolean;
  is_video?: boolean;
}
export interface TelegramMessageOrigin {
  type: "user" | "hidden_user" | "chat" | "channel";
  date?: number;
  sender_user?: TelegramUser;
  sender_user_name?: string;
  sender_chat?: TelegramChat;
  chat?: TelegramChat;
  message_id?: number;
  author_signature?: string;
}
export interface TelegramInvoice {
  title: string;
  description: string;
  currency: string;
  total_amount: number;
}
export interface TelegramGiveaway {
  prize_description?: string;
  prize_star_count?: number;
  premium_subscription_month_count?: number;
  winner_count?: number;
  has_public_winners?: boolean;
}
export interface TelegramMessage {
  message_id: number;
  message_thread_id?: number;
  date: number;
  chat: TelegramChat;
  from?: TelegramUser;
  sender_chat?: unknown;
  text?: string;
  entities?: TelegramEntity[];
  caption?: string;
  caption_entities?: TelegramEntity[];
  forward_origin?: TelegramMessageOrigin;
  forward_from?: TelegramUser;
  forward_from_chat?: TelegramChat;
  forward_sender_name?: string;
  forward_date?: number;
  via_bot?: TelegramUser;
  reply_to_message?: { message_id?: number; from?: TelegramUser };
  migrate_to_chat_id?: number;
  photo?: TelegramPhotoSize[];
  animation?: TelegramAnimation;
  audio?: TelegramAudio;
  document?: TelegramDocument;
  video?: TelegramVideo;
  video_note?: TelegramVideoNote;
  voice?: TelegramVoice;
  sticker?: TelegramSticker;
  contact?: TelegramContact;
  dice?: TelegramDice;
  game?: TelegramGame;
  poll?: TelegramPoll;
  venue?: TelegramVenue;
  location?: TelegramLocation;
  checklist?: TelegramChecklist;
  story?: { id: number; chat?: TelegramChat };
  invoice?: TelegramInvoice;
  giveaway?: TelegramGiveaway;
  giveaway_winners?: TelegramGiveaway;
  paid_media?: { star_count?: number; paid_media?: unknown[] };
  widget?: { width?: number; height?: number };
  rich_message?: { blocks?: unknown[] };
}
/** Text a participant can address the bot in, or caption an attachment can. */
export function addressedText(message: TelegramMessage): string | undefined {
  return message.text ?? message.caption;
}
export function addressedEntities(
  message: TelegramMessage,
): TelegramEntity[] | undefined {
  return message.text !== undefined
    ? message.entities
    : message.caption_entities;
}
export interface Membership {
  status: string;
  is_member?: boolean;
}
export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  my_chat_member?: {
    chat: TelegramChat;
    from: TelegramUser;
    date: number;
    old_chat_member: Membership;
    new_chat_member: Membership;
  };
}

export function isMember(value: Membership): boolean {
  return (
    ["member", "administrator", "creator"].includes(value.status) ||
    (value.status === "restricted" && value.is_member === true)
  );
}

export function isGroup(chat: TelegramChat): boolean {
  return chat.type === "group" || chat.type === "supergroup";
}

export function conversationKey(message: TelegramMessage): string {
  return `${message.chat.id}:${message.message_thread_id ?? 0}`;
}

/** Entity offsets use UTF-16, as JavaScript string.slice does. */
export function isAddressed(
  message: TelegramMessage,
  botId: number,
  username: string,
): boolean {
  if (!message.from || message.from.is_bot || message.sender_chat) return false;
  // A reply addresses the bot even when the reply itself carries no text,
  // for example a forwarded poll or a shared contact card.
  if (message.reply_to_message?.from?.id === botId) return true;
  const body = addressedText(message);
  if (!body?.trim()) return false;
  return (addressedEntities(message) ?? []).some((entity) => {
    const text = body
      .slice(entity.offset, entity.offset + entity.length)
      .toLowerCase();
    if (entity.type === "mention") return text === `@${username.toLowerCase()}`;
    if (entity.type === "text_mention") return entity.user?.id === botId;
    if (entity.type === "bot_command")
      return text === `/ask@${username.toLowerCase()}`;
    return false;
  });
}

export function chunks(text: string, limit = 3800): string[] {
  // Account for astral Unicode characters without splitting surrogate pairs.
  const output: string[] = [];
  let current = "";
  for (const character of text) {
    if (current.length + character.length > limit) {
      output.push(current);
      current = "";
    }
    current += character;
  }
  if (current) output.push(current);
  return output;
}
