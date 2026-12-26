import glyphs from "./glyphs.json";

// Why the site is called dsns: "ds" is Dominic Seung and "ns" is Newton Seung.
//
// Scene 1 turns "dsns.dev" into "Dominic Newton Seung". Both s's become the same S, and ".dev" is recycled into letters
// the name needs. Scene 2 drops "Newton", leaving the everyday "Dominic Seung". Scene 3 thickens the
// other letters from left to right until they match the bold initials.
//
// glyphs.json holds DM Sans outlines: bold for the domain and initials, regular for the rest. Each morph lists outlines
// with the same number of points, so blending them point by point turns one letter into the other. A last outline, where
// there is one, is the bold weight the letter ends on, and "gains" is how much wider that makes each letter.
const LEAVE = 2250;
const THICKEN = 2980;

export const DURATION = 3800;
export const ASCENT = 860;
export const HEIGHT = 1120;

type Contours = number[][][];
type Motion = { start: number; length: number };
/** Letters with a halo pass in front of others, so they get an outline in the background color to stay legible. */
type Letter = { d: string; x: number; y: number; scale: number; opacity: number; halo?: boolean };
type Piece = (time: number) => Letter;

const { domain, name, domainScale, domainWidth, gains } = glyphs;
const morphs = glyphs.morphs as Record<string, Contours>;
const letters = glyphs.letters as Record<string, Contours>;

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

/** Blends the first outline into the second by `amount`, then the second into the third by `weight`. */
const reshape = (contours: Contours, amount: number, weight = 0) =>
	contours
		.map(([from, to = from, bold = to]) => {
			const at = (i: number) => mix(mix(from[i], to[i], amount), bold[i], weight).toFixed(1);
			let path = "";
			for (let i = 0; i < from.length; i += 2) path += `${i ? "L" : "M"}${at(i)} ${at(i + 1)}`;
			return path + "Z";
		})
		.join("");

const closing = (time: number) => glide(progress(time, { start: LEAVE + 60, length: 800 }));

/** How far a letter of "Dominic Seung" has thickened. */
const weight = (index: number, time: number) => {
	const position = index < N ? index : index - S + N;
	return smooth(progress(time, { start: THICKEN + position * 35, length: 400 }));
};

/** Room gained by the letters before `index` as they thicken. */
const gained = (index: number, time: number) => gains.slice(0, index).reduce((total, gain, i) => total + (gain && gain * weight(i, time)), 0);

/** Where a letter of the name belongs, closing the space left by "Newton" and making room for thicker letters. */
const nameX = (index: number, time: number) => name[index] - (index >= S ? NEWTON_WIDTH * closing(time) : 0) + gained(index, time);

/** A letter of the domain that slides over and reshapes into a letter of the name, arcing by `lift` on the way. */
const become =
	(letter: string, from: number, to: number, motion: Motion, lift = 0): Piece =>
	(time) => {
		const amount = glide(progress(time, motion));
		return {
			d: reshape(morphs[letter], amount, weight(to, time)),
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
		return { d: reshape(morphs.dot, amount, weight(to, time)), x: mix(domain[4], nameX(to, time), amount), y: -420 * 4 * x * (1 - x), scale: mix(domainScale, 1, amount), opacity: 1, halo: true };
	};

/** A letter the domain doesn't have, rising into its place. */
const grow =
	(letter: string, to: number, start: number): Piece =>
	(time) => {
		const x = progress(time, { start, length: 420 });
		const amount = pop(x);
		const half = (name[to + 1] - name[to] || 600) / 2;
		const scale = mix(0.4, 1, amount);
		return { d: reshape(letters[letter], weight(to, time)), x: nameX(to, time) + half * (1 - scale), y: 180 * (1 - amount), scale, opacity: clamp(x * 2.5) };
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

/** Width of the visible text in em, for layouts that center it. */
export const widthAt = (time: number) => {
	const opened = mix(domainWidth, glyphs.width, glide(progress(time, SEUNG)));
	return (opened - NEWTON_WIDTH * closing(time) + gained(name.length, time)) / 1000;
};
