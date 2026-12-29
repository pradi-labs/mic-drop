// Siren with sentences (#158): one sentence at a time, sliding up, then down, in turn. Each card
// moves on by itself. The check is how far the voice ranged over the whole take, in semitones
// (pitch_range in analysis/app/exercises.py). It reads the pitch, not the words.

export type Slide = "up" | "down";
export type SlideCard = { text: string; slide: Slide; start: number; end: number }; // seconds into the take

/** Pairs: the first builds up, the second settles it, so the slide fits what it says. */
const SETS: [string, string][][] = [
  [
    ["You will never guess who I met at the station today!", "It was my old maths teacher, in a bright pink jacket."],
    ["Do you know what she said when she saw me?", "She said I still owed her one homework book."],
    ["I opened the door, and the whole room went quiet!", "They were all hiding, and I had come home early."],
    ["Are you really going to eat all of that by yourself?", "I am, and I’m not going to share any of it."],
    ["We ran for the last train with only ten seconds left!", "The doors closed, and we sat down and laughed."],
    ["What would you do if nobody could ever say no to you?", "I would take one long holiday and sleep."],
    ["The phone rang three times in the middle of the night!", "It was my brother, asking for the wifi password."],
    ["Have you ever seen the sun come up over the sea?", "It is slow and silent, and then everything is gold."],
    ["And the winner of this year’s big prize is you!", "Thank you, I really did not expect this at all."],
    ["Can you believe we finished the whole thing in one day?", "Now I want to go home and do nothing."],
    ["There was a tiny kitten sitting inside my shoe!", "So I wore my slippers to work that morning."],
    ["Shall we try it one more time, even bigger than before?", "Yes, and after that we can finally rest."],
  ],
  [
    ["Guess what I found at the back of the old cupboard!", "It was a letter my grandfather wrote in 1962."],
    ["Did he ever tell you how he met your grandmother?", "He sat in the wrong seat on the right bus."],
    ["I pressed the button, and all the lights went out!", "The whole street was dark for about an hour."],
    ["Who told you that I was planning a surprise?", "You did, last night, when you were half asleep."],
    ["The ball is going up, and up, and over the wall!", "And that is the end of our game for today."],
    ["Do you think it’s too late to learn the guitar?", "My aunt started at sixty, and she plays every evening."],
    ["I counted the money again, and there was more than before!", "I had been counting one pocket twice."],
    ["Is that smoke coming out of the kitchen window?", "It’s only my father, making his famous toast."],
    ["We climbed for five hours, and then we saw the top!", "We sat on a rock and nobody said a word."],
    ["Would you say yes if they offered you the job tomorrow?", "I would think about it for one second."],
    ["My little sister just beat me at chess in nine moves!", "I taught her everything she knows, sadly."],
    ["Are you ready to hear the best part of the story?", "In the end, everyone got home safe and dry."],
  ],
  [
    ["Something is moving behind the curtain, can you see it?", "It’s the fan, it has been the fan all along."],
    ["I got the email, and I read it four times to be sure!", "I start on Monday, and I still can’t believe it."],
    ["Why is there a goat standing in our living room?", "It followed me home, and it seems very happy here."],
    ["The rain stopped, and suddenly everyone ran outside!", "The air was cool, and the ground smelled wonderful."],
    ["Have you told your parents about your big plan yet?", "I’m waiting until after dinner, when they’re calm."],
    ["He threw the keys, and I caught them with one hand!", "Nobody was looking, so nobody believes me."],
    ["What if we just got in the car and kept driving?", "We’d run out of petrol somewhere near Pune."],
    ["The crowd was counting down, five, four, three, two, one!", "And then the screen said, please wait."],
    ["Could you hear me singing from all the way over there?", "The whole building could, and they were very polite."],
    ["I tasted it, and it was the best mango of my life!", "I bought six more, and they were all sour."],
    ["Is this the same place we came to when we were kids?", "The tree is still here, and so is the bench."],
    ["One more floor, and we will see the whole city!", "It was worth every single one of those stairs."],
  ],
  [
    ["Quick, look up, there are hundreds of them in the sky!", "They fly south every winter, and they never get lost."],
    ["Did you really walk all the way here in this heat?", "I did, and I would like some cold water now."],
    ["The teacher called my name, and I jumped out of my chair!", "She only wanted to give me my pen back."],
    ["How many times have you watched that same film?", "Enough to know every word, and I still cry."],
    ["They opened the box, and everybody leaned in closer!", "It was empty, except for one small note."],
    ["Do you want to know what was written on it?", "It said, better luck next year, with a smile."],
    ["My flight was cancelled, and then it was back on again!", "I slept through all of it at gate nine."],
    ["Can we keep him, if I promise to walk him every day?", "You can, but he sleeps in the kitchen."],
    ["I said it out loud, and the whole class started clapping!", "I sat down slowly and tried not to smile."],
    ["What’s the bravest thing you have ever done?", "I told the truth when a lie was much easier."],
    ["Three, two, one, and the whole sky lit up with colour!", "Then it was quiet, and we walked home."],
    ["Will you remember this day when you are very old?", "I think I’ll remember it better than any other."],
  ],
];

const LOOK_S = 2.2; // to see the card and take a breath
const WORD_S = 0.42; // a word, slid slowly: about 140 a minute

/** A take stopped before this many sentences isn't sent, so it doesn't use a try. */
export const MIN_CARDS = 12;

const round = (s: number) => Math.round(s * 100) / 100;

/** The day's 24 cards, about two and a half minutes. The same all day, a new set tomorrow. */
export function cardsFor(day: string): SlideCard[] {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  let at = 0;
  return SETS[n % SETS.length].flat().map((text, i) => {
    const start = at;
    at = round(at + LOOK_S + WORD_S * text.split(/\s+/).length);
    return { text, slide: i % 2 ? "down" : "up", start, end: at };
  });
}

/** Which card is on screen, `elapsed` seconds in. The last one stays until the take stops. */
export function cardAt(cards: SlideCard[], elapsed: number): number {
  const i = cards.findIndex((c) => elapsed < c.end);
  return i < 0 ? cards.length - 1 : i;
}
