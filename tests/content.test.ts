import test from "node:test";
import assert from "node:assert/strict";
import { forwardOrigin, messageContent, renderText } from "../shared/content.ts";
import type { TelegramMessage } from "../shared/telegram.ts";

const base = (extra: Partial<TelegramMessage>): TelegramMessage => ({
  message_id: 1,
  date: 100,
  chat: { id: 10, type: "private" },
  from: { id: 10 },
  ...extra,
});

test("plain text is rendered with links that Telegram keeps out of the text", () => {
  const text = "Read the report";
  assert.equal(
    renderText(text, [
      { type: "text_link", offset: 9, length: 6, url: "https://example.com/r" },
    ]),
    "Read the report (https://example.com/r)",
  );
  assert.equal(
    messageContent(base({ text })),
    text,
    "no entities leaves the message unchanged",
  );
  assert.equal(
    messageContent(
      base({
        text: "see https://example.com",
        entities: [
          {
            type: "text_link",
            offset: 4,
            length: 19,
            url: "https://example.com",
          },
        ],
      }),
    ),
    "see https://example.com",
    "a visible URL is not repeated",
  );
});

test("a forwarded quiz renders its question, options and known answer", () => {
  const content = messageContent(
    base({
      forward_origin: {
        type: "channel",
        chat: { id: -500, type: "channel", title: "Daily Quiz", username: "dailyquiz" },
        author_signature: "Editors",
      },
      poll: {
        question: "Which planet is largest?",
        options: [{ text: "Mars" }, { text: "Jupiter" }],
        type: "quiz",
        is_anonymous: true,
        total_voter_count: 42,
        correct_option_ids: [1],
        explanation: "Jupiter is the largest planet.",
      },
    }),
  );
  assert.equal(
    content,
    [
      "Forwarded from Daily Quiz (@dailyquiz) · Editors",
      [
        "Poll (quiz, 42 votes): Which planet is largest?",
        "1. Mars",
        "2. Jupiter",
        "Correct answer: 2. Jupiter",
        "Explanation: Jupiter is the largest planet.",
      ].join("\n"),
    ].join("\n\n"),
  );
});

test("a forwarded contact card keeps the name, phone and Telegram identity", () => {
  assert.equal(
    messageContent(
      base({
        forward_origin: {
          type: "user",
          sender_user: { id: 5, first_name: "Ada", last_name: "Lovelace" },
        },
        contact: {
          first_name: "Grace",
          last_name: "Hopper",
          phone_number: "+1 555 0100",
          user_id: 99,
        },
      }),
    ),
    [
      "Forwarded from Ada Lovelace",
      "Contact card: Grace Hopper · +1 555 0100 · Telegram user 99",
    ].join("\n\n"),
  );
});

test("media captions, hidden forwarders and media facts reach the agent", () => {
  const content = messageContent(
    base({
      forward_origin: { type: "hidden_user", sender_user_name: "Anonymous" },
      caption: "Look at this",
      caption_entities: [
        { type: "text_link", offset: 0, length: 4, url: "https://example.com" },
      ],
      photo: [
        { width: 90, height: 90 },
        { width: 1280, height: 720 },
      ],
    }),
  );
  assert.equal(
    content,
    [
      "Forwarded from Anonymous",
      "Look (https://example.com) at this",
      "[Photo 1280×720]",
    ].join("\n\n"),
  );
});

test("checklists, venues, dice and legacy forwards are described", () => {
  assert.equal(
    messageContent(
      base({
        checklist: {
          title: "Release",
          tasks: [
            { id: 1, text: "Tag the release", completion_date: 100 },
            { id: 2, text: "Publish notes" },
          ],
        },
      }),
    ),
    "Checklist: Release\n- [x] Tag the release\n- [ ] Publish notes",
  );
  assert.equal(
    messageContent(
      base({
        venue: {
          location: { latitude: 55.75, longitude: 37.61 },
          title: "Café",
          address: "Tverskoy Blvd, 26",
        },
      }),
    ),
    "Venue: Café · Tverskoy Blvd, 26 · 55.75, 37.61",
  );
  assert.equal(
    messageContent(base({ dice: { emoji: "🎲", value: 5 } })),
    "Dice: 🎲 rolled 5",
  );
  assert.equal(
    forwardOrigin(
      base({
        forward_from: { id: 7, username: "old_sender" },
        forward_date: 1,
      }),
    ),
    "Forwarded from @old_sender",
  );
});

test("service messages without participant content are not requests", () => {
  assert.equal(
    messageContent(
      base({ text: undefined, ...{ new_chat_members: [{ id: 3 }] } }),
    ),
    undefined,
  );
  assert.equal(messageContent(base({ text: "   " })), undefined);
});
