# Design notes

**Direction:** a Showa-era toy-card print. Menko were cheap printed cards that children slammed on the ground, so the page looks like one: vermillion with sun rays, cream paper, hard ink outlines, offset shadows, a red stamp for the winner.

**Why this one:** the strongest rival sites (Candle Clash, Oxturn) and MagicBlock's own site are dark. Cream and vermillion can't be mistaken for them.

| Reference | What we took |
|---|---|
| marvelsnap.com | One radial burst that points at the cards |
| Candle Clash | A free way to play in the first screen |
| Oxturn | Real on-chain numbers and real quotes on the landing page |
| NN/g on onboarding | Tutorials get skipped, so the hero is playable and practice coaches one step at a time |

**Tokens** live in `app/src/index.css` and `app/src/landing.css`: Fraunces for headings, IBM Plex Sans for text, Plex Mono for numbers. Vermillion `#b8341d`, cream `#fdf6e6`, ink `#1d1b17`, paper `#f2eadb`.

**Rules:** one main action per screen. Numbers on screen are live or read from the chain, or labelled as practice. Plain words first, protocol names second. Motion stops when the visitor asks for reduced motion.
