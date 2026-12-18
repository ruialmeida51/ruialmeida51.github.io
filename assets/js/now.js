/*
 * The "Currently" strip, the WoW card and the reading shelf. Edit this file to update
 * the site's hand-written live bits, no HTML needed. RuneScape and Steam update themselves.
 */
window.NOW = {
	playing: "RuneScape & WoW Forever",
	playingFromSteam: true, // show the most-played Steam game of the last two weeks instead, when there is one
	building: "Plannot & Mr. Weble",
	exploring: "Using AI without outsourcing my thinking",
	listening: "Guitar, tennis and the gym",

	// WoW Forever character (Roy Minem, EU, Normal ruleset). Blizzard's API fills in level,
	// item level, spec, guild, class and faction when it can; these are the fallback.
	// dungeons and lastRun are always from here. Leave a field null to hide it.
	wow: {
		className: "Warrior",
		level: 57,
		itemLevel: null,
		dungeons: null,
		spec: "Protection",
		guild: null,
		lastRun: null
	},

	// Reading shelf, newest first. status is free text ("reading, ch. 6", "finished Dec 2026").
	// done: true turns the marker green. take: the one thing worth keeping, in a sentence.
	// e.g. { title: "A Philosophy of Software Design", status: "finished Dec 2026", done: true, take: "..." }
	shelf: []
};
