// The recitation, split into the levels of the forest path.
// Edit the words here; everything else (levels, scoring, practice) reads from this file.

export type Who = "lion" | "mouse";

export interface Line {
	text: string;
	/** Who is speaking the quoted part, so it can be coloured lion-gold or mouse-pink. */
	who?: Who;
	/** Acting tip shown above the line. */
	cue?: string;
	/** Say it big and loud. */
	big?: boolean;
	moral?: boolean;
}

export interface Level {
	id: string;
	title: string;
	icon: string;
	blurb: string;
	lines: Line[];
}

export const LEVELS: Level[] = [
	{
		id: "opening",
		title: "Opening",
		icon: "👋",
		blurb: "Greet the judges and invite everyone into the forest.",
		lines: [
			{
				text: "Good morning, respected judges, teachers and my dear friends!",
				cue: "Big smile, look at the audience",
			},
			{
				text: "Have you ever wondered how a tiny mouse could save a mighty lion?",
				cue: "Ask it like a real question",
			},
			{
				text: "Come! Let me take you into the forest with the story of “The Lion and the Mouse!”",
				cue: "Wave your hand: come along!",
			},
			{ text: "Once upon a time...", cue: "Slow and soft" },
		],
	},
	{
		id: "sleeping",
		title: "The Sleeping Lion",
		icon: "😴",
		blurb: "The mouse wakes the mighty lion and begs to be let go.",
		lines: [
			{
				text: "Once upon a time, in a deep green forest, there lived a big and mighty lion. He was the king of the jungle. All the animals were afraid of him.",
			},
			{
				text: "One sunny afternoon, the lion was sleeping peacefully under a big tree. Suddenly, a little mouse came running and jumping over the lion's body.",
				cue: "Quiet for sleeping, quick for running",
			},
			{ text: "The lion woke up with a loud roar!" },
			{
				text: "“ROARRR! Who disturbed my sleep?” shouted the lion.",
				who: "lion",
				big: true,
				cue: "Big, loud lion voice!",
			},
			{ text: "He caught the little mouse with his huge paw.", cue: "Show the big paw" },
			{
				text: "The poor mouse trembled with fear and cried, “Oh, dear King Lion! Please don't eat me! I am very small. Please let me go. One day, I may help you!”",
				who: "mouse",
				cue: "Small, shaky mouse voice",
			},
			{ text: "The lion laughed loudly." },
			{
				text: "“Ha! Ha! Ha! You are so tiny! How can such a little mouse help a mighty lion like me?”",
				who: "lion",
				cue: "Laugh! Hands on tummy",
			},
			{ text: "But the lion felt kind and let the mouse go." },
			{
				text: "The mouse happily ran away, saying, “Thank you, King Lion! I will never forget your kindness!”",
				who: "mouse",
				cue: "Happy mouse voice",
			},
		],
	},
	{
		id: "net",
		title: "The Net",
		icon: "🪢",
		blurb: "The lion is trapped in a hunter's net and roars for help.",
		lines: [
			{
				text: "A few days later, the lion was walking through the forest. Suddenly, he got caught in a hunter's net!",
				cue: "Surprised face on “suddenly”",
			},
			{
				text: "He tried to escape, but the net was very strong. He pulled and pulled, but he could not get free.",
				cue: "Pull with your arms",
			},
			{
				text: "The lion roared loudly, “HELP! HELP! Somebody, please help me!”",
				who: "lion",
				big: true,
				cue: "Loud and worried",
			},
			{ text: "The little mouse heard the lion's roar and quickly came running." },
		],
	},
	{
		id: "rescue",
		title: "The Rescue",
		icon: "🐭",
		blurb: "Nibble, nibble! The tiny mouse sets the lion free.",
		lines: [
			{
				text: "When he saw the lion, he said, “Don't worry, my dear King! I will help you!”",
				who: "mouse",
				cue: "Brave little voice",
			},
			{ text: "The little mouse began to bite the strong ropes with his tiny, sharp teeth." },
			{ text: "Nibble, nibble, nibble!", big: true, cue: "Act out nibbling with your fingers" },
			{ text: "Soon, the ropes broke, and the lion was free!", cue: "Arms open wide: free!" },
			{
				text: "The lion looked at the little mouse and said, “Thank you, my little friend! I was wrong to think you were too small to help me.”",
				who: "lion",
				cue: "Gentle lion voice",
			},
			{
				text: "The mouse smiled and replied, “Even the smallest friend can be a great help!”",
				who: "mouse",
				cue: "Smile!",
			},
			{ text: "From that day onwards, the lion and the mouse became the best of friends." },
		],
	},
	{
		id: "moral",
		title: "The Moral",
		icon: "💛",
		blurb: "Finish with the lesson and a big thank you.",
		lines: [
			{
				text: "Moral: Kindness is never wasted. Even the smallest creature can make a big difference.",
				moral: true,
				cue: "Slow and clear, look at the judges",
			},
			{ text: "Thank you!", big: true, cue: "Smile and bow" },
		],
	},
];

/** The final challenge: the whole speech in one go. */
export const STAGE: Level = {
	id: "stage",
	title: "The Big Stage",
	icon: "🎭",
	blurb: "Perform the whole speech, start to finish!",
	lines: LEVELS.reduce<Line[]>((all, l) => all.concat(l.lines), []),
};

export const ALL_LEVELS: Level[] = LEVELS.concat([STAGE]);
