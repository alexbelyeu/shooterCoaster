## 2027-01-01 — The Boss Rush and Grand Tour tickets have pictures of their own, shut or open (builder, #3363)

**Context:** #2249 left both tickets on the drawn postcard because neither is a single world. Under ten rendered worlds they showed the same drawing and looked unfinished.
**Decision:** The Boss Rush shows the Magma Titan, the Grand Tour all ten worlds' pictures on one sheet. Both show while the ticket is still shut, unlike a boarded world: they are what the stars are for, and the Daily Run's ticket already shows worlds not open yet. They load only when scrolled to and aren't in `keepStills`: the tablet and desktop walls hide a ticket's picture, so saving them ahead would be ~48 KB for nothing. The service worker keeps each one as it is shown.
**Consequences:** `tour.webp` is made from the other files in `public/worlds/`, so a re-shot or new world needs `npm run stills -- --only <id>,tour`.
