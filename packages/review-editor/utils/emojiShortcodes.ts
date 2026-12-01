/**
 * GitHub emoji shortcodes (`:warning:`) as the characters GitHub draws for them. Comment bodies from the forge keep the
 * codes; GitHub turns them into emoji when it shows a comment, so this does the same for the ones reviews and bots
 * use. An unknown code stays as written. Never inside code: inline code spans and fenced blocks are left alone.
 */
const SHORTCODES: Record<string, string> = {
  '+1': '👍', thumbsup: '👍', '-1': '👎', thumbsdown: '👎', ok_hand: '👌', clap: '👏', pray: '🙏', raised_hands: '🙌',
  wave: '👋', muscle: '💪', point_right: '👉', point_left: '👈', point_up: '☝️', point_down: '👇', v: '✌️',
  eyes: '👀', eye: '👁️', brain: '🧠', handshake: '🤝', writing_hand: '✍️',
  smile: '😄', smiley: '😃', grinning: '😀', grin: '😁', laughing: '😆', joy: '😂', sweat_smile: '😅', wink: '😉',
  blush: '😊', slightly_smiling_face: '🙂', upside_down_face: '🙃', thinking: '🤔', thinking_face: '🤔', neutral_face: '😐',
  confused: '😕', worried: '😟', disappointed: '😞', cry: '😢', sob: '😭', scream: '😱', sweat: '😓', unamused: '😒',
  rage: '😡', angry: '😠', heart_eyes: '😍', sunglasses: '😎', nerd_face: '🤓', exploding_head: '🤯', partying_face: '🥳',
  facepalm: '🤦', man_facepalming: '🤦‍♂️', woman_facepalming: '🤦‍♀️', shrug: '🤷', zipper_mouth_face: '🤐', see_no_evil: '🙈',
  heart: '❤️', broken_heart: '💔', green_heart: '💚', blue_heart: '💙', yellow_heart: '💛', purple_heart: '💜', sparkling_heart: '💖',
  fire: '🔥', sparkles: '✨', star: '⭐', star2: '🌟', boom: '💥', zap: '⚡', tada: '🎉', confetti_ball: '🎊', rocket: '🚀',
  '100': '💯', trophy: '🏆', medal_sports: '🏅', crown: '👑', gem: '💎', gift: '🎁', balloon: '🎈', party_popper: '🎉',
  warning: '⚠️', no_entry: '⛔', no_entry_sign: '🚫', stop_sign: '🛑', rotating_light: '🚨', exclamation: '❗', heavy_exclamation_mark: '❗',
  grey_exclamation: '❕', question: '❓', grey_question: '❔', interrobang: '⁉️', bangbang: '‼️', information_source: 'ℹ️',
  white_check_mark: '✅', heavy_check_mark: '✔️', ballot_box_with_check: '☑️', x: '❌', negative_squared_cross_mark: '❎',
  heavy_multiplication_x: '✖️', heavy_plus_sign: '➕', heavy_minus_sign: '➖', o: '⭕', red_circle: '🔴', orange_circle: '🟠',
  yellow_circle: '🟡', green_circle: '🟢', large_blue_circle: '🔵', blue_circle: '🔵', purple_circle: '🟣', white_circle: '⚪',
  black_circle: '⚫', red_square: '🟥', orange_square: '🟧', yellow_square: '🟨', green_square: '🟩', blue_square: '🟦',
  white_large_square: '⬜', black_large_square: '⬛', large_orange_diamond: '🔶', large_blue_diamond: '🔷',
  small_orange_diamond: '🔸', small_blue_diamond: '🔹', red_triangle_pointed_up: '🔺', red_triangle_pointed_down: '🔻',
  arrow_right: '➡️', arrow_left: '⬅️', arrow_up: '⬆️', arrow_down: '⬇️', arrow_upper_right: '↗️', arrow_lower_right: '↘️',
  arrows_counterclockwise: '🔄', arrows_clockwise: '🔃', repeat: '🔁', leftwards_arrow_with_hook: '↩️', arrow_right_hook: '↪️',
  hourglass: '⌛', hourglass_flowing_sand: '⏳', stopwatch: '⏱️', alarm_clock: '⏰', calendar: '📆', date: '📅', clock: '🕐',
  bug: '🐛', beetle: '🪲', ant: '🐜', bee: '🐝', honeybee: '🐝', snail: '🐌', turtle: '🐢', rabbit: '🐰', racehorse: '🐎',
  robot: '🤖', ghost: '👻', alien: '👽', skull: '💀', poop: '💩', hankey: '💩', see_no_evil_monkey: '🙈', unicorn: '🦄',
  wrench: '🔧', hammer: '🔨', hammer_and_wrench: '🛠️', gear: '⚙️', nut_and_bolt: '🔩', toolbox: '🧰', link: '🔗', paperclip: '📎',
  lock: '🔒', unlock: '🔓', key: '🔑', shield: '🛡️', bomb: '💣', microscope: '🔬', telescope: '🔭', mag: '🔍', mag_right: '🔎',
  bulb: '💡', memo: '📝', pencil: '📝', pencil2: '✏️', page_facing_up: '📄', page_with_curl: '📃', bookmark: '🔖',
  books: '📚', book: '📖', open_book: '📖', notebook: '📓', clipboard: '📋', pushpin: '📌', round_pushpin: '📍',
  file_folder: '📁', open_file_folder: '📂', card_index_dividers: '🗂️', package: '📦', inbox_tray: '📥', outbox_tray: '📤',
  email: '📧', envelope: '✉️', mailbox: '📫', bell: '🔔', no_bell: '🔕', loudspeaker: '📢', mega: '📣', speech_balloon: '💬',
  thought_balloon: '💭', label: '🏷️', chart_with_upwards_trend: '📈', chart_with_downwards_trend: '📉', bar_chart: '📊',
  computer: '💻', desktop_computer: '🖥️', keyboard: '⌨️', iphone: '📱', floppy_disk: '💾', cd: '💿', satellite: '📡',
  globe_with_meridians: '🌐', earth_africa: '🌍', earth_americas: '🌎', world_map: '🗺️', construction: '🚧', traffic_light: '🚥',
  checkered_flag: '🏁', triangular_flag_on_post: '🚩', white_flag: '🏳️', dart: '🎯', game_die: '🎲', jigsaw: '🧩',
  art: '🎨', lipstick: '💄', test_tube: '🧪', dna: '🧬', pill: '💊', syringe: '💉', ambulance: '🚑', fire_engine: '🚒',
  recycle: '♻️', wastebasket: '🗑️', broom: '🧹', soap: '🧼', sponge: '🧽', moneybag: '💰', dollar: '💵', euro: '💶',
  heavy_dollar_sign: '💲', credit_card: '💳', chart: '💹', scales: '⚖️', balance_scale: '⚖️',
  coffee: '☕', beer: '🍺', beers: '🍻', cake: '🍰', birthday: '🎂', pizza: '🍕', cookie: '🍪', apple: '🍎', lemon: '🍋',
  sunny: '☀️', cloud: '☁️', umbrella: '☔', snowflake: '❄️', rainbow: '🌈', seedling: '🌱', herb: '🌿', four_leaf_clover: '🍀',
  white_flower: '💮', rose: '🌹', sunflower: '🌻', cactus: '🌵', evergreen_tree: '🌲', deciduous_tree: '🌳',
  new: '🆕', free: '🆓', up: '🆙', cool: '🆒', ok: '🆗', sos: '🆘', top: '🔝', soon: '🔜', back: '🔙', end: '🔚', on: '🔛',
  one: '1️⃣', two: '2️⃣', three: '3️⃣', four: '4️⃣', five: '5️⃣', six: '6️⃣', seven: '7️⃣', eight: '8️⃣', nine: '9️⃣', keycap_ten: '🔟',
  zero: '0️⃣', hash: '#️⃣', asterisk: '*️⃣', copyright: '©️', registered: '®️', tm: '™️',
  ship: '🚢', airplane: '✈️', car: '🚗', bus: '🚌', train: '🚆', bike: '🚲', running: '🏃', walking: '🚶', dancer: '💃',
  thumbsup_tone1: '👍🏻', thumbsup_tone2: '👍🏼', thumbsup_tone3: '👍🏽', thumbsup_tone4: '👍🏾', thumbsup_tone5: '👍🏿',
  shipit: '🚀', octocat: '🐙', octopus: '🐙', squirrel: '🐿️', crab: '🦀', snake: '🐍', whale: '🐳', dolphin: '🐬',
};

/** The emoji for one shortcode (without colons), or undefined when it is not one we know. */
export function emojiFor(code: string): string | undefined {
  return Object.hasOwn(SHORTCODES, code) ? SHORTCODES[code] : undefined;
}

const SHORTCODE = /:([a-z0-9_+-]+):/g;

function replaceInText(text: string): string {
  return text.replace(SHORTCODE, (whole, code: string) => emojiFor(code) ?? whole);
}

/** Markdown with GitHub shortcodes as emoji, outside fenced code blocks and inline code spans. */
export function emojifyMarkdown(markdown: string): string {
  if (!markdown.includes(':')) return markdown;
  const lines = markdown.split('\n');
  let fence: string | null = null;
  return lines
    .map((line) => {
      const opener = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
      if (fence) {
        if (opener && opener[1]![0] === fence[0] && opener[1]!.length >= fence.length) fence = null;
        return line;
      }
      if (opener) {
        fence = opener[1]!;
        return line;
      }
      // Inline code spans keep their text: split on backtick runs and change only the parts outside them.
      return line.split(/(`+[^`]*`+)/).map((part) => (part.startsWith('`') ? part : replaceInText(part))).join('');
    })
    .join('\n');
}
