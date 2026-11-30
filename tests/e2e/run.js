/* Run:  npm test            (all)     |   node tests/run.js "setlist"   (only tests whose name contains the text) */
const {run}=require('./harness');
/* EvoLyric tests that check the scrolling lyrics screen: EvoBeat shows the drum stage there instead (see beat.test.js) */
const SKIP=[
  ['Lyrics: opening a song shows its title and one chip per section','EvoBeat: voice tags are not drum sections'],
  ['Lyrics: a song always opens paused, and auto-scroll moves','EvoBeat: the metronome runs instead of auto-scroll'],
  ['Lyrics: tapping a section chip jumps to that section','EvoBeat: the chip jumps the beat stage (beat.test.js)'],
  ['Lyrics: voice sections keep their colours','EvoBeat: voice tags are not drum sections'],
  ['Lyrics: annotations are drawn on top of the lyrics','EvoBeat: lyrics are not shown'],
  ['Versions: a tap outside or Back closes the panel','EvoBeat: the Speed/Versions bubbles are replaced by the BPM bubble'],
  ['Tone: saturation 0 makes the whole UI monochrome','EvoBeat: checks lyric highlights'],
  ['user content: lyrics, sections, titles and categories stay as written','EvoBeat: checks lyric lines on the lyrics screen'],
  ['Web Lyric: Save to Library (header button) turns the temporary song','EvoBeat: checks the lyrics scroll position']];
run(['./beat.test.js','./home.test.js','./lyrics.test.js','./weblyric.test.js','./evonote.test.js',/* autosec: EvoLyric's Auto Section works on the text box, which EvoChords/EvoBeat do not show */'./tone.test.js','./tour.test.js','./editor.test.js','./setlist.test.js','./categories.test.js','./friends.test.js','./data.test.js','./i18n.test.js','./polish.test.js','./motion.test.js','./empty.test.js','./account.test.js','./safety.test.js','./guest.test.js','./usercontent.test.js','./import.test.js','./egg.test.js','./pwa.test.js','./lite.test.js'].map(f=>require.resolve(f)),SKIP);
