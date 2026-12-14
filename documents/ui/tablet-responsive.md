# Tablet support for arbitration and fight list

Responsive review for
[#1034](https://github.com/softwaremagico/KendoTournamentManager/issues/1034).

## Devices and breakpoints

The critical screens are used by referees and table staff on 10" tablets:

| Device class | CSS viewport | Orientation |
|--------------|--------------|-------------|
| 10" tablet | 810 x 1080 | portrait |
| 10" tablet | 1080 x 810 | landscape |
| Small tablet / large phone | 768 x 1024 | portrait |

Breakpoints applied:

- `max-width: 1024px`: the fight container drops its `800px` minimum width
  and the toolbar wraps with 44px buttons. This covers every 10" tablet in
  portrait.
- `max-width: 900px`: the individual fight and untie scoreboards drop their
  `600px` minimum width so they shrink with the viewport instead of overflowing.
- `(pointer: coarse)`: the fault area grows to a 44px-wide hit target.

Landscape 10" tablets are wider than `1024px`, so they keep the desktop layout
and already fit without scrolling.

## Changes

### Fight list (`views/fight-list`, `views/participant-fight-list`)

- Removed the forced `min-width: 800px` on the scroll container below `1024px`.
- Toolbar (`upper-menu`) now wraps and every icon button is at least `44 x 44`
  CSS px, while keeping the same icons.
- The desktop/projector layout is untouched above `1024px`.

### Scoreboard (`components/fight`, `components/untie-fight`)

- The fight and untie boards can shrink below `600px` on narrow tablets.
- Score cells are `50 x 50` and remain big enough for a finger.
- The fault cell keeps its triangle drawing but its tap area is `44px` wide on
  touch devices.
- Participant names keep their ellipsis, so long names never push the board
  wider.

### Timer (`components/timer`)

- The minutes/seconds inputs declare `inputmode="numeric"` and
  `pattern="[0-9]*"`, so mobile browsers open the numeric keypad instead of the
  full keyboard.
- Timer buttons keep a `45 x 50` target.

## Manual checklist

Verified by static layout review and the existing component tests; a physical
tablet pass is still recommended before the event. For each orientation
(portrait and landscape):

1. Open a tournament, enter the fight list and select a duel.
2. Confirm there is no horizontal scrollbar and the top toolbar is fully
   visible.
3. Score points on both sides, add a fault and undo it. Every tap must land on
   the intended cell.
4. Start, pause and reset the timer, and edit minutes/seconds. The numeric
   keypad must open.
5. Repeat on the read-only participant fight list.

## Known exceptions

- Projector mode is intentionally wide and is meant for a projector or a large
  screen, not for a tablet.
- Editing dialogs with print-oriented fixed widths (accreditations, diplomas,
  images) are unchanged; they are not part of the arbitration flow.
