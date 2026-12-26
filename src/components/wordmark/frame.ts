import glyphs from "./glyphs.json";

// Why the site is called dsns: "ds" is Dominic Seung and "ns" is Newton Seung.
//
// Scene 1 unfolds "ds" into "Dominic Seung". Both s's become the same S, ".dev" is recycled into letters the name
// needs, and the n tucks itself into the gap between the words.
// Scene 2 opens that n up into "Newton", which pushes "Seung" aside.
//
// glyphs.json holds DM Sans outlines: bold for the domain and initials, regular for the rest. Each morph is a pair of
// outlines with the same number of points, so blending them point by point turns one letter into the other.
const NEWTON_ENTERS = 1250;

export const DURATION = 2090;
export const WIDTH = glyphs.width;
export const ASCENT = 860;
export const HEIGHT = 1120;

type Contours = number[][][];
type Motion = { start: number; length: number };
/** Letters with a halo pass in front of others, so they get an outline in the background color to stay legible. */
type Shape = { d: string; transform: string; opacity: number; halo?: boolean };

const { domain, name, domainScale, letters } = glyphs;
const morphs = glyphs.morphs as Record<string, Contours>;

const D = 0;
const N = 7;
const S = 13;
const NEWTON_WIDTH = name[S] - name[N];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const progress = (time: number, { start, length }: Motion) => clamp((time - start) / length);
const glide = (x: number) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);
const settle = (x: number) => 1 - (1 - x ** 1.5) ** 4;
const smooth = (x: number) => x * x * (3 - 2 * x);
const pop = (x: number) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;

const place = (x: number, y: number, scale = 1) => `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(4)})`;

const reshape = (letter: string, amount: number) =>
	morphs[letter]
		.map(([from, to]) => {
			let path = "";
			for (let i = 0; i < from.length; i += 2) path += `${i ? "L" : "M"}${mix(from[i], to[i], amount).toFixed(1)} ${mix(from[i + 1], to[i + 1], amount).toFixed(1)}`;
			return path + "Z";
		})
		.join("");

/** "Seung" waits where "Newton" will be until scene 2. */
const seungOffset = (time: number) => -NEWTON_WIDTH * (1 - settle(progress(time, { start: NEWTON_ENTERS, length: 760 })));
const nameX = (index: number, time: number) => name[index] + (index >= S ? seungOffset(time) : 0);

/** A letter of the domain that slides over and reshapes into a letter of the name, arcing by `lift` on the way. */
const become =
	(letter: string, from: number, to: number, motion: Motion, lift = 0) =>
	(time: number): Shape => {
		const amount = glide(progress(time, motion));
		const y = -lift * 4 * amount * (1 - amount);
		return { d: reshape(letter, amount), transform: place(mix(domain[from], nameX(to, time), amount), y, mix(domainScale, 1, amount)), opacity: 1, halo: to === S };
	};

/** The dot of ".dev" splits in two and hops onto the i's of Dominic. */
const hop =
	(to: number, motion: Motion) =>
	(time: number): Shape => {
		const x = progress(time, motion);
		const amount = smooth(x);
		return { d: reshape("dot", amount), transform: place(mix(domain[4], name[to], amount), -420 * 4 * x * (1 - x), mix(domainScale, 1, amount)), opacity: 1, halo: true };
	};

/** A letter the domain doesn't have, rising into its place. */
const grow =
	(letter: keyof typeof letters, to: number, start: number) =>
	(time: number): Shape => {
		const x = progress(time, { start, length: 420 });
		const amount = pop(x);
		const half = (name[to + 1] - name[to] || 600) / 2;
		const scale = mix(0.4, 1, amount);
		return { d: letters[letter], transform: place(nameX(to, time) + half * (1 - scale), 180 * (1 - amount), scale), opacity: clamp(x * 2.5) };
	};

const SEUNG: Motion = { start: 40, length: 820 };

/** Travels between the two s's while folding away, then opens up again as "N". */
const newtonInitial = (time: number): Shape => {
	const gap = name[N] - 125;
	if (time < NEWTON_ENTERS) {
		const folded = smooth(progress(time, { start: 140, length: 380 }));
		return { d: reshape("N", 0), transform: place(mix(domain[2], gap, glide(progress(time, SEUNG))), 0, domainScale * (1 - folded)), opacity: 1, halo: true };
	}
	const x = progress(time, { start: NEWTON_ENTERS + 60, length: 560 });
	const amount = pop(x);
	return { d: reshape("N", smooth(clamp(x * 1.3))), transform: place(mix(gap, name[N], amount), 0, amount), opacity: 1, halo: true };
};

const pieces = [
	become("D", 0, D, { start: 0, length: 560 }),
	grow("o", 1, 330),
	grow("m", 2, 380),
	grow("i", 3, 430),
	grow("n", 4, 480),
	grow("i", 5, 530),
	hop(3, { start: 120, length: 640 }),
	hop(5, { start: 200, length: 640 }),
	become("c", 5, 6, SEUNG, -430),
	newtonInitial,
	grow("e", 8, NEWTON_ENTERS + 200),
	grow("w", 9, NEWTON_ENTERS + 255),
	grow("t", 10, NEWTON_ENTERS + 310),
	grow("o", 11, NEWTON_ENTERS + 365),
	grow("n", 12, NEWTON_ENTERS + 420),
	become("S", 1, S, SEUNG, 330),
	become("S", 3, S, SEUNG, 330),
	become("e", 6, 14, { start: 80, length: 780 }),
	become("u", 7, 15, { start: 100, length: 760 }),
	grow("n", 16, 560),
	grow("g", 17, 620)
];

export const frame = (time: number) => pieces.map((piece) => piece(time));
