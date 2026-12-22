// The tongue twister of the day on Stage (#122): a small warm-up before today's exercise. Ten
// old favourites, handed down with no known author or long out of copyright, spread among thirty
// of our own. Each works one or two sounds, named beside it. The Green Room's tongue twister
// exercise (#123) can use the same list.

export const TWISTERS = [
  "She sells seashells by the seashore, but the shells she sells are surely seashells.", // s, sh
  "Vivek’s van wove west while Wendy’s wagon veered away.", // v, w
  "Farhan’s fresh French fries fell from the first-floor fridge.", // f, fr
  "Pack the black backpack back in the back of the Batmobile.", // p, b, k
  "Peter Piper picked a peck of pickled peppers. A peck of pickled peppers Peter Piper picked. If Peter Piper picked a peck of pickled peppers, where’s the peck of pickled peppers Peter Piper picked?", // p
  "Theo’s thirsty therapist threw thirteen thermoses through the theatre.", // th
  "Lara’s lorry rarely rolls along the lower lane.", // l, r
  "Chaya’s chef shouldn’t chop such short, chunky chillies.", // ch, sh
  "Six slippery snails slid slowly seaward, searching for shiny silver shells.", // s, sl, sh
  "Toby’s tidy teapot tipped twice, totally by accident.", // t
  "Grumpy Girish grew greener grass behind the great grey garage.", // gr
  "Mumbai’s Monday monsoon made Mona’s mum miss many meetings.", // m
  "A proper copper coffee pot, a proper copper coffee pot, a proper copper coffee pot.", // p, k
  "Would Wasim’s washing wait while we wash the white windows?", // w, sh
  "Quick clerks quote crooked clocks quite calmly.", // kw, kl
  "Shy Shreya shared six short speeches she should’ve shortened.", // sh, s
  "Red leather, yellow leather, red leather, yellow leather. Rarely really rolling red leather.", // l, r
  "Bilal’s glossy blue globe glows below the blinds.", // bl, gl
  "Dev dug a deep ditch, then Dhruv ditched the digging.", // d, dh
  "Five fluffy phoenixes fled from four furious falcons.", // f, fl
  "Which wristwatches are Swiss wristwatches, and which Swiss wristwatches are wristwatches?", // w, s, ch
  "Rahul’s railway relatives really relish lemon rolls.", // r, l
  "Nani never noticed nine naughty nephews nibbling nankhatai.", // n
  "Stubborn Stanley’s stapler stopped stapling at Stuti’s stationery store.", // st
  "Six sleek swans swam swiftly southwards, while seven swift swallows swept silently skywards.", // s, sw
  "Bold Balbir’s builder billed a blind bulldog double.", // b, l, d
  "Jaya’s jolly judge juggled juicy jamuns.", // j
  "Think: nothing’s nothing until something thin sings.", // th, ng
  "Betty Botter bought some butter, but she said the butter’s bitter. If I put it in my batter, it will make my batter bitter.", // b, t
  "Pallavi’s plumber placed plenty of pliers on the plastic platter.", // pl
  "Zoya’s lazy zebra zigzags as Zara’s easy ox dozes.", // z
  "Kabir’s kooky cook keeps cracked cookies in khaki cupboards.", // k
  "Brisk brave brigadiers brandished broad bright blades, blundering boldly behind blue banners.", // br, bl
  "Every evening, Vani’s violin wins over weary villagers.", // v, w
  "Sasha’s sister should stash six sheets in Shashi’s suitcase.", // s, sh
  "Tanvi’s taxi took twenty-two tight turns to Tata Theatre.", // t, tw
  "Three free throws thrilled thirty-three thoughtful throwers throughout Thursday.", // th, fr
  "Chirag’s cheeky chicken chose chutney over cheese.", // ch
  "Gita gave Garima a glittering green glass goblet.", // g, gl
  "Clever Chris clicked, cropped and crumpled Clara’s crooked clippings.", // kl, kr
];

/** The day's tongue twister ("2026-12-22"): the same all day, each one once every 40 days. */
export function twisterFor(day: string): string {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return TWISTERS[n % TWISTERS.length];
}
