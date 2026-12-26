import glyphs from "./glyphs.json";

// Why the site is called dsns: "ds" is Dominic Seung and "ns" is Newton Seung.
//
// Scene 1 turns "dsns.dev" into "Dominic Newton Seung". Both s's become the same S, and ".dev" is recycled into letters
// the name needs. Scene 2 drops "Newton", leaving the everyday "Dominic Seung". Scene 3 thins the bold initials
// down to the weight of the other letters.
//
// glyphs.json holds DM Sans outlines: bold for the domain and initials, regular for the rest. Each morph lists outlines
// with the same number of points, so blending them point by point turns one letter into the other. D and S have a third
// outline, their regular weight.
const LEAVE = 2250;
const THIN = 3050;

export const DURATION = 3600;
export const ASCENT = 860;
export const HEIGHT = 1120;

type Contours = number[][][];
type Motion = { start: number; length: number };
/** Letters with a halo pass in front of others, so they get an outline in the background color to stay legible. */
type Letter = { d: string; x: number; y: number; scale: number; opacity: number; halo?: boolean };
type Piece = (time: number) => Letter;

const { domain, name, domainScale, domainWidth, letters, thinner } = glyphs;
const morphs = glyphs.morphs as Record<string, Contours>;

const D = 0;
const N = 7;
const S = 13;
const NEWTON_WIDTH = name[S] - name[N];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const progress = (time: number, { start, length }: Motion) => clamp((time - start) / length);
const glide = (x: number) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);
const smooth = (x: number) => x * x * (3 - 2 * x);
const pop = (x: number) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;

const reshape = (letter: string, amount: number, thinning = 0) =>
	morphs[letter]
		.map(([from, to, thin = to]) => {
			const at = (i: number) => mix(mix(from[i], to[i], amount), thin[i], thinning).toFixed(1);
			let path = "";
			for (let i = 0; i < from.length; i += 2) path += `${i ? "L" : "M"}${at(i)} ${at(i + 1)}`;
			return path + "Z";
		})
		.join("");

const thinning = (time: number) => smooth(progress(time, { start: THIN, length: DURATION - THIN }));
const closing = (time: number) => glide(progress(time, { start: LEAVE + 60, length: 800 }));

/** Where a letter of the name belongs, closing the space left by "Newton" and by the thinner initials. */
const nameX = (index: number, time: number) => {
	let x = name[index];
	if (index > D) x -= thinner.D * thinning(time);
	if (index >= S) x -= NEWTON_WIDTH * closing(time);
	if (index > S) x -= thinner.S * thinning(time);
	return x;
};

/** A letter of the domain that slides over and reshapes into a letter of the name, arcing by `lift` on the way. */
const become =
	(letter: string, from: number, to: number, motion: Motion, lift = 0): Piece =>
	(time) => {
		const amount = glide(progress(time, motion));
		return {
			d: reshape(letter, amount, thinning(time)),
			x: mix(domain[from], nameX(to, time), amount),
			y: -lift * 4 * amount * (1 - amount),
			scale: mix(domainScale, 1, amount),
			opacity: 1,
			halo: to === N || to === S
		};
	};

/** The dot of ".dev" splits in two and hops onto the i's of Dominic. */
const hop =
	(to: number, motion: Motion): Piece =>
	(time) => {
		const x = progress(time, motion);
		const amount = smooth(x);
		return { d: reshape("dot", amount), x: mix(domain[4], nameX(to, time), amount), y: -420 * 4 * x * (1 - x), scale: mix(domainScale, 1, amount), opacity: 1, halo: true };
	};

/** A letter the domain doesn't have, rising into its place. */
const grow =
	(letter: keyof typeof letters, to: number, start: number): Piece =>
	(time) => {
		const x = progress(time, { start, length: 420 });
		const amount = pop(x);
		const half = (name[to + 1] - name[to] || 600) / 2;
		const scale = mix(0.4, 1, amount);
		return { d: letters[letter], x: nameX(to, time) + half * (1 - scale), y: 180 * (1 - amount), scale, opacity: clamp(x * 2.5) };
	};

/** Sinks a letter of "Newton" back out the way `grow` letters came in, last letter first. */
const leave =
	(index: number, piece: Piece): Piece =>
	(time) => {
		const letter = piece(time);
		const x = progress(time, { start: LEAVE + (S - 1 - index) * 55, length: 340 });
		const amount = x * x;
		const half = (name[index + 1] - name[index]) / 2;
		const scale = mix(1, 0.4, amount);
		return { ...letter, x: letter.x + half * (1 - scale), y: letter.y + 180 * amount, scale: letter.scale * scale, opacity: letter.opacity * (1 - smooth(x)) };
	};

const SEUNG: Motion = { start: 40, length: 1050 };

const pieces: Piece[] = [
	become("D", 0, D, { start: 0, length: 560 }),
	grow("o", 1, 330),
	grow("m", 2, 390),
	grow("i", 3, 450),
	grow("n", 4, 510),
	grow("i", 5, 570),
	hop(3, { start: 120, length: 700 }),
	hop(5, { start: 200, length: 700 }),
	become("c", 5, 6, { start: 60, length: 820 }, -430),
	leave(8, become("e", 6, 8, { start: 100, length: 850 }, -330)),
	leave(9, become("w", 7, 9, { start: 100, length: 850 }, -330)),
	leave(10, grow("t", 10, 740)),
	leave(11, grow("o", 11, 800)),
	leave(12, grow("n", 12, 860)),
	leave(N, become("N", 2, N, { start: 40, length: 900 }, 100)),
	become("S", 1, S, SEUNG, 760),
	become("S", 3, S, SEUNG, 480),
	grow("e", 14, 860),
	grow("u", 15, 920),
	grow("n", 16, 980),
	grow("g", 17, 1040)
];

export const frame = (time: number) =>
	pieces.map((piece) => {
		const { x, y, scale, ...shape } = piece(time);
		return { ...shape, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(4)})` };
	});

const REST_WIDTH = glyphs.width - NEWTON_WIDTH - thinner.D - thinner.S;

/** Width of the visible text in em, for layouts that center it. */
export const widthAt = (time: number) => mix(mix(domainWidth, glyphs.width, glide(progress(time, SEUNG))), REST_WIDTH, closing(time)) / 1000;
