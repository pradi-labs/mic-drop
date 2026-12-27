// Rush and Land with the words (#134): made-up stories to tell in your own style, one per card in
// CARDS' order (rush.ts). Fast cards run 65 to 85 words and slow ones 25 to 42, so a story takes
// 3 to 4 minutes with the right contrast. Seven, one for each day of a focus week.

import { TOPICS } from "./rush";

export type Story = { title: string; parts: string[] };

export const STORIES: Story[] = [
  {
    title: "The wedding cake",
    parts: [
      "It’s my cousin Neha’s wedding, a Saturday in December, four hundred guests, one tiny hall in Jaipur. There are lights on every tree, two uncles arguing about parking, a band warming up in the wrong key, and somebody’s toddler running around with a whole plate of gulab jamuns. I’m in a borrowed sherwani that’s one size too small, I’ve slept about three hours, and I’ve been awake since five because I volunteered to help.",
      "My job is simple. Pick up the cake, bring it to the hall, put it on the table. That’s it. Three tiers, white icing, little sugar flowers down the side, ordered two months ago from the best bakery in the city. I’ve got my friend Kabir driving, I’ve got a cardboard box, I’ve got two cushions from my aunt’s sofa, and I’ve got forty minutes. Honestly, what could possibly go wrong?",
      "A dog ran across the road. Kabir hit the brakes. And behind me, very softly, I heard the cake slide. I turned around. The top tier was on the floor.",
      "Now, you have to understand, Neha didn’t care about the flowers. She didn’t care about the band, or the food, or the photographer. She had asked for one thing, this cake, because her grandmother used to bake one just like it every birthday, and her grandmother wasn’t there to see the wedding. So this wasn’t dessert. It was the one thing in that whole hall that was really hers.",
      "So we go! Kabir swings the car around, we race back to the bakery, it’s closed, I’m banging on the shutter, a man upstairs is shouting at me, I’m shouting back, and finally the baker comes down in his slippers! He looks at the cake, he looks at me, he grabs a bowl, he grabs a knife, and he starts icing right there on the bonnet of the car while Kabir holds up a phone torch!",
      "We reached the hall eleven minutes late. The cake was leaning. One side had no flowers at all. Neha walked up to it. She looked at it for a long time. And then she started to cry.",
      "I’m ready to apologise, I’ve got a whole speech, and she grabs my arm and says her grandmother’s cakes always leaned! Every single one! There’s a photo from 1998 to prove it! So now everybody’s laughing, the band’s playing, still in the wrong key, the uncles have made up, Kabir’s eating icing off his sleeve, and that crooked cake is gone in about six minutes flat!",
      "I had spent the whole night trying to make it perfect. But nobody remembers a perfect cake. They remember that one. Sometimes, the broken version is the one people love.",
    ],
  },
  {
    title: "The wrong interview",
    parts: [
      "So it’s my first proper job interview, a Monday morning in Bengaluru, eleven o’clock sharp. I’ve ironed my shirt twice, I’ve polished shoes that nobody’s going to look at, I’ve got four copies of my CV in a plastic folder, and I’ve had two coffees and no breakfast. The office is on the ninth floor of one of those glass buildings where every floor looks the same, and the lift plays very calm music that isn’t helping at all.",
      "I had a plan. I’d read the company’s website, all of it, even the page about cookies. I’d practised my introduction in the mirror, in the shower, and once, by accident, to a delivery guy. I knew their products, their founders, their last three announcements. I was going to walk in, shake hands, tell them about my college project, ask two clever questions, and walk out with a job. That was the plan.",
      "Ten minutes in, the interviewer stopped. She looked at my CV. She looked at me. And she said, “I’m sorry. Which company do you think this is?”",
      "I should explain. There were two companies on that floor. One made software for hospitals, and that’s the one I’d studied for a week. The other one sold pet food. Same corridor, same grey door, same kind of plant next to the reception. And I had just spent ten minutes telling a pet food company how much I admired their work in heart surgery. She’d been nodding very politely the entire time.",
      "So I jump up, I say sorry about six times, I knock over the water, I grab my folder, all four CVs go flying, and she’s on the floor helping me pick them up! It’s eleven fifteen, I’m late for the real one, I’m running down the corridor with wet sleeves, I push open the other door, and there are three people sitting there, looking at the clock!",
      "I could have lied. I could have blamed the traffic. But I took a breath, and I told them the truth. All of it. Even the heart surgery. There was a long silence.",
      "And then the man in the middle just loses it! He’s laughing so hard he has to take his glasses off! He says they’ve been getting that other company’s parcels for two years, there’s a sack of dog biscuits in the kitchen right now! After that it isn’t even an interview, it’s just four people talking, and by the time I get down to the street my phone’s ringing, and I’ve got the job!",
      "I had prepared for every question except the one that mattered. What do you do when it goes wrong? You tell the truth. And you walk in anyway.",
    ],
  },
  {
    title: "The last bus",
    parts: [
      "This is about four years ago, a little hill town in Himachal, the last week of October. There are three of us, Riya, Sameer and me, and we’ve got one backpack each, one packet of biscuits between us, and a map that Sameer drew on the back of a restaurant bill. The sky’s completely clear, the tea costs ten rupees, there’s a brown dog who’s decided he belongs to us, and we’ve got the whole day to ourselves.",
      "The idea was to walk up to a lake, eat lunch, take some photos, and be back in town by five, because the last bus leaves at five thirty. Two hours up, one hour there, two hours down. Easy. Sameer had asked a shopkeeper, the shopkeeper had said it was a lovely walk, and nobody had thought to ask him how long it takes people who don’t live on a mountain and don’t climb it every day.",
      "It took us four hours to reach the top. The lake was beautiful. And then Riya looked at her watch, and nobody said anything. The sun was already going down.",
      "Here’s the thing about the mountains. It isn’t like the city, where it gets dark and somebody turns on a light. The temperature drops ten degrees in half an hour. We had thin jackets, one phone with any battery, no torch, and no signal since the morning. The path had a steep drop on the left side the whole way down, and we’d only just managed it in broad daylight, with plenty of stops.",
      "So we run! Well, we sort of slide! Sameer’s in front shouting out every loose stone, Riya’s holding the phone up for light, I’m carrying two bags, my shoe’s coming apart, it’s getting darker every minute, and we come to a place where the path splits in two, and the map just stops! He’d run out of restaurant bill! Left or right, left or right, and all three of us are pointing in different directions!",
      "And then the dog sat down. He looked at us. He got up, and he walked to the right. He stopped, and he waited. So we followed him, in the dark, without a word.",
      "Forty minutes later we see lights! Actual lights! We’re running down the last bit of road, the bus is already moving, Riya’s waving both arms, the conductor’s banging on the side, the whole bus is cheering, and we fall in through the back door! And I turn around to call the dog, and he’s already trotting back up the hill, like it’s nothing, like he does this every single evening!",
      "We never learned his name. I think about him more than I think about the lake. We thought we had adopted him that morning. But he was the one looking after us.",
    ],
  },
  {
    title: "The night before the exam",
    parts: [
      "Picture my hostel room in second year. It’s eleven at night, it’s the middle of April, the fan’s making that clicking noise, and there are notes on the bed, notes on the floor, notes stuck to the cupboard with toothpaste because we’d run out of tape. My roommate Arjun’s asleep with a textbook on his face. There’s cold Maggi in a steel mug, there are six empty tea cups, and there’s one exam between me and the summer holidays.",
      "I’d actually done it properly this time. For two whole weeks I’d made a schedule, with colours, and I’d followed it. Every chapter finished, every formula on a card, every old paper solved at least once. All I had to do was read through my notes one last time, sleep by midnight, wake up at seven, eat something sensible, and walk to the hall like a person who has their life together. I was almost proud of myself.",
      "At eleven fifteen, I opened the class group to check the room number. There were ninety messages. I read the first one. The exam wasn’t physics. It was mathematics.",
      "And this wasn’t a small test. This was the paper with forty percent of the marks, the one the seniors warned us about on the very first day. Physics was on Thursday. I had read the timetable wrong, I’d copied it wrong onto my beautiful coloured schedule, and I’d followed that schedule perfectly for fourteen days. I hadn’t opened the maths book since March. I wasn’t even completely sure where the maths book was.",
      "So I throw a pillow at Arjun! He sits up, he says “What, what, is it a fire?”, I say it’s worse, it’s maths! And he’s out of bed, he’s pulling books from under the table, he’s banging on doors, and in five minutes there are seven people in our room! Somebody’s got notes, somebody’s got a whiteboard, somebody’s got more Maggi, and they’re taking turns, one chapter each, fast as they can, all night long!",
      "At four in the morning, I stopped. I said, “You all have the same exam. You should be sleeping.” Nobody looked up. And Arjun said, “Then hurry up and understand it.”",
      "I walked into that hall on zero sleep with ink on my face! First question, chapter two, that was Meera’s! Third question, that was Arjun’s, he’d drawn it on the cupboard! I’m writing so fast my hand’s cramping, I’m hearing their voices in my head, and when the results come out three weeks later I’ve got seventy one! Not the top, not even close, but I ran down that corridor like I’d won the World Cup!",
      "I don’t remember most of that maths now. I remember seven people on my floor at four in the morning. I had planned everything on my own. And I passed because I wasn’t alone.",
    ],
  },
  {
    title: "The empty stage",
    parts: [
      "College festival, final year, the biggest night of the whole year. There are two thousand people on the lawn, there’s a stage the size of a tennis court, there are speakers taller than me, food stalls all down one side, and a smell of popcorn and wet grass because it had rained that morning. I’m backstage with a headset, a clipboard and a torch, feeling extremely important, because this year, for the first time, I’m the one running the show.",
      "We had it planned to the minute. Dance at seven, comedy at seven thirty, and then at eight o’clock the main act, a proper band from Mumbai, the reason everyone had bought a ticket. I’d booked them in August. I’d checked the hotel, the van, the sound, even the brand of water the singer likes. I had a list with sixty two things on it, and by six in the evening, sixty one of them had a tick.",
      "At seven forty, my phone rang. It was the band’s driver. The highway was flooded. They had turned back an hour ago. They weren’t coming. And I had twenty minutes.",
      "You need to know how much was riding on this. We’d sold every ticket. The money was for the new library, the principal was sitting in the front row with her whole family, and the festival had nearly been cancelled the year before because something exactly like this had happened. If two thousand people started shouting for refunds, there wouldn’t be a next year. And every single person backstage had stopped what they were doing and was looking straight at me.",
      "So I grab the microphone from the stand and I start asking! Who can sing? Who can play anything? A boy from the lighting team puts his hand up, he plays guitar! The girl selling popcorn sings in a choir! One of the security guards says he used to play the drums, twenty years ago, at weddings! They’ve never met, they’ve got eight minutes, they’re arguing about the key, somebody’s taping a broken stick together, and the crowd’s already clapping for the band!",
      "They walked out. Three people nobody knew. The clapping stopped. It was so quiet, I could hear the generator behind the stage. And then she closed her eyes, and she began to sing.",
      "By the second line there are phone lights going up, by the chorus the entire lawn’s singing, and the guard is hitting those drums like he’s been waiting twenty years, because he has! They only know four songs, so they play them twice, and nobody cares! The principal’s dancing, my headset’s fallen off, I’m crying and laughing at the same time, and not one person, not one, asked for their money back!",
      "I still have that list. Sixty two things. The best part of the night wasn’t on it. You can plan everything, and you should. But look around first. The people you need may already be there.",
    ],
  },
  {
    title: "The phone call",
    parts: [
      "It was an ordinary Tuesday, about half past six, and I was in an auto somewhere near Andheri station, not moving at all. There was a bus on one side, a cement truck on the other, a man selling phone covers through the window, and the driver was telling me his views on cricket, politics and onions, in that order. I had a laptop bag on my knees, a dead umbrella, and eleven unread messages from work, all marked urgent.",
      "All I wanted was to get home. I’d worked it all out. Reach by seven thirty, order something, finish the slides for the morning, answer those messages, sleep by one, and do it all again tomorrow. I’d been living like that for about eight months. I’d missed two birthdays and a school reunion, I’d stopped playing badminton, and I kept telling everybody that it was only until this project was over, and then I’d have time.",
      "Then my phone rang. It was my father. He never calls on a weekday. He said, “Are you busy?” And I said the thing I always say. I said, “I’ll call you back.”",
      "Now, my father’s not a man who talks much. He sends good morning pictures with flowers on them, he asks if I’ve eaten, and that’s about it. In twenty six years I don’t think he’d ever told me he was worried about anything. So when he rings at half past six on a Tuesday, it means he’s thought about it all day, he’s picked up the phone and put it down again, and then finally he’s pressed the button.",
      "And I’m sitting there, looking at the screen, and something just feels wrong! So I pay the driver, I jump out right there in the middle of the traffic, I’m squeezing between the bus and the truck, it’s starting to rain, the umbrella won’t open, I’m under the roof of a paan shop, completely soaked, and I’m calling him back, and it’s ringing, and ringing, and ringing, and he isn’t picking up!",
      "Then he answered. I said, “Papa, what happened?” And he said, “Nothing happened. I made your favourite dal today. I just wanted to tell somebody.”",
      "I didn’t go home that night! I went straight to the station, I got on the last train with no bag and no ticket for the morning, I messaged work and said the slides would be late, and nothing terrible happened, nothing at all! I reached at midnight, dripping wet, he opened the door in his old sweater, he shouted at me for not carrying an umbrella, and then we ate cold dal, straight from the pan, standing up in the kitchen!",
      "The slides were for a meeting I can’t even remember. I remember the dal. I always thought I’d have time later. But later isn’t a promise. So now, when he calls, I pick up.",
    ],
  },
  {
    title: "The penalty",
    parts: [
      "I’m fourteen, it’s the inter-school football final, and it’s so hot that the goalkeeper’s put a wet towel on his head. There’s one stand, half of it’s in the shade, and that’s where all the parents are fighting for seats. Our school’s never won this thing, not once in thirty years. We’ve got borrowed shin pads, a goalpost that wobbles when you look at it, and a coach, Mr D’Souza, who’s already lost his voice and it’s only half time.",
      "My plan for the day was to sit on the bench. That’s what I did. I was the substitute’s substitute. I carried the water, I counted the balls, I clapped in the right places, and I was very happy with that arrangement, because nobody can blame you for anything when you’re holding the water. I’d brought a comic with me. I’d told my mother not to bother coming, because there was honestly nothing to see.",
      "Four minutes left. One goal each. Our striker went down, holding his ankle. The referee pointed to the spot. Penalty. And Mr D’Souza turned around, and he looked at me.",
      "I need to explain why he did that. Every evening after practice, when everybody had gone home, I used to stay back and kick a ball at the wall behind the canteen. Same corner, a hundred times, just because I liked the sound it made. I thought nobody knew. I’d never told a single person. But his office window was right above that wall, and it turns out he’d been watching me do it for two years.",
      "So now I’m running on! My laces are undone, my shirt’s on backwards, somebody’s shouting my name and I don’t even know who! The other team’s laughing, their goalkeeper’s jumping up and down, he’s huge, he’s got an actual moustache! I put the ball down, it rolls away, I put it down again, my legs are shaking, the whole stand’s on its feet, and I look over at the coach, and he just points at the canteen!",
      "And everything went quiet. I wasn’t in a final any more. I was behind the canteen. It was evening. It was just me, and the wall, and that one corner. I took three steps.",
      "And it’s in! It hits the post, it hits the goalkeeper’s back, and it rolls over the line, slowest goal in the history of football! I don’t care! They’re all on top of me, I can’t breathe, somebody’s poured the water on my head, my own water, and Mr D’Souza’s found his voice again and he’s dancing with the principal! And up in the stand, right at the back, is my mother, who’d come anyway!",
      "People say I got lucky that day. Maybe I did. But I’d taken that shot a thousand times, when nobody was watching. Or so I thought. Somebody usually is.",
    ],
  },
];

/** The day's story, and `skip` further along the list for "Another story". */
export function storyFor(day: string, skip = 0): Story {
  return ofDay(STORIES, day, skip);
}

/** The day's topic for a story of your own. */
export function topicFor(day: string, skip = 0): string {
  return ofDay(TOPICS, day, skip);
}

function ofDay<T>(items: T[], day: string, skip: number): T {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return items[(n + skip) % items.length];
}
