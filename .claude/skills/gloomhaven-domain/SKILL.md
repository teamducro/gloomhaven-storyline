---
name: gloomhaven-domain
description: How the tracker models each Gloomhaven game in code. Load before touching scenarios/unlocks, achievements, sheets, characters, items, buildings, events or campaign storage/sync, or when a Gloomhaven term's code meaning is unclear.
---

# Gloomhaven domain

Terms: [`GLOSSARY.md`](../../../GLOSSARY.md); keep code names in code. Paths relative to `resources/js/` unless starting with `cypress/`, `resources/`, `plans/` or `docs/` (the last two are gitignored: main checkout only, not in worktrees).

Read the reference for every game your change touches: [gh](references/gh.md) (+ FC), [gh2](references/gh2.md), [fh](references/fh.md), [jotl](references/jotl.md), [cs](references/cs.md), [mp](references/mp.md), [cq](references/cq.md).

## Term → code

| Glossary | Code |
|---|---|
| Game | `models/Game.js`: `gh gh2 fh fc jotl cs mp cq` (`fc`, `mp`, `cq` aren't Games); current: `app.game`; `GameData.isAvailableIn(game, story)`: free games (jotl, cs) are always available, `story.games` lists only purchasable gh, fh |
| Campaign | localStorage blob `app.campaignId` / `app.campaignData`; local = `'local'` |
| Shared campaign / share link | `apiModels/Story.js` (`campaignId = '_' + story.id`, `app.story`) / `StoryLink.js` |
| Party sheet | `models/Sheet.js` (gh, fc, jotl, cs) |
| Campaign sheet | FH `models/CampaignSheet.js`; GH2 `Sheet.js` |
| Party | `sheet.characters` (uuid → class id) |
| Sheet unlock | `sheet.unlocks` (index-keyed; list per Party page) |
| Scenario state | `models/ScenarioState.js` |
| Requirement | `required_by` (logic), `requirements` (text), `models/Requirement.js` (tokens) |
| Branch choice | `choices` / `scenario.choice` |
| Conclusion decision | `prompt` / `promptChoice` / `services/ChoiceService.js` |
| Story summary | `models/Quest.js`, `quests` in `games/{game}.json`, `QuestValidator` |
| Personal quest | `models/PersonalQuest.js`, `character.quest` |
| City rule | `AchievementGroup` `CR`, `CR2`; other exclusive groups `ART`, FH `CORE`/`JAR` |
| Prosperity / checkmark | `SheetCalculations.calculateProsperity` / `sheet.effectiveProsperityIndex` (use this) = `prosperityIndex` (ticked by hand) + `donationChecks`; old campaigns migrate once (`Sheet.migrateDonationProsperity`) |
| Retire / Abandon / Remove | Cloud: `CharacterRepository.archiveCharacter`; local: `retireCharacter` (events) / `abandonCharacter` (re-locks open quest scenarios); `removeCharacter` deletes |
| Perk checkmark | `character.checks`; ✔ in reward text = perk: completed scenarios' `perk_reward` raise the allowed perks (`Characters.vue scenarioPerks`) |
| Draw / return to deck | `sheet.deckOrder[type]` (top → bottom), `mixins/DrawsEventCards.js`: top card drawn, moved to the bottom; a newly checked card reshuffles the deck on the next draw |
| Outcome / event history | `sheet.eventHistory` `[{card, choice, removed, date}]` (both sheet models), `EventHistory.vue`; reopening a card from history records nothing |
| Sacrifice | `sheet.removedItems` (item id → count), subtracted in `ItemAvailability`; Sacrifice/Restore in `BuyItem.vue` |
| Monster type | scenario `monsters` (slugs, names in `lang/*/monsters.js`), every game; filter on the Scenarios page |
| FAQ | scenario `faq` / `conclusion_faq` (text in `lang/*/scenarios.js`), collapsible in the scenario modal |
| Item design | `sheet.itemDesigns` |
| FH vehicle, wall, town feature, world sticker | `models/Overlay.js` |
| Brew | `AlchemySection.unlock()` |
| Diary / diary chapter | `services/Diary.js` diffs every `Storable.store()` into entries (`DiaryChanges.js`), silent inside `app.diary.quietly()` (loading, syncing, resetting); shown in `CampaignDiary.vue` |

## Storage

- One blob holds **every** game. Keys from each model's `key()`: `scenario-{game}-{id}`, `achievement-{id}` / `achievementgroup-{id}` (not game-scoped, hence GH2 `G2`/`P2` ids), `sheet` (gh **and** fc) / `sheet-{game}`, `campaign-fh`, `character-{uuid}`, `building-{game}-{id}`, `overlay-{game}-{id}`, `diary-{uuid}` / `diary-baseline-{game}` (`models/DiaryEntry.js`).
- Current/enabled games are **device** settings (`store 'game'`, `'gamesEnabled'`); the Gloomhaven edition (gh or gh2) is per campaign (`sheet.edition`), survives a reset.
- `StorySyncer` runs after each validation; newer `updated_at` wins on load; Echo channel `story.{id}`. Share links hold only the local campaign, without tombstones, versions and floor, and overwrite the local campaign on import. `Reseter` resets all games: it takes the server's copy, writes a tombstone per key and stores the highest version as top-level `floor_version` (a number, not a model), above which `Versionable` starts again; a pushed tombstone is removed from the blob.

## Scenario unlocking

Data: `scenarios` in `games/{game}.json` (GH+FC: `gh.json`). `ScenarioValidator` ≤5 passes, then `AchievementValidator`, `QuestValidator`, `StorySyncer.store()`.

- `hidden` → visible: `root`, a complete `linked_from` parent (respecting `choice`), `treasures_to`, or `solo` class unlocked/in party. Visible `is_side` never re-hides.
- `required_by`: OR of AND-groups `{complete, incomplete}`; ints = scenarios, strings = achievements or tokens `rope boat sled calendar puzzle`; `hidden`/`hidden_when` display-only. Unmet → `required`, met → `incomplete`. An `incomplete` achievement that is gained makes the scenario `required`, not `blocked`, because it can be lost again; the achievement modal still labels these "Blocks" (`ScenarioRepository.requiredBy(a, types)`).
- `requires_event: "C-SoX1"` keeps a scenario or manual achievement out of view until that event is on the sheet (`Sheet.hasEvent`).
- Requirement text: `lang scenarios.{game}-{id}.requirements` when it exists, else the raw `requirements`.
- `blocks_on`: OR of `{complete, incomplete, lost}` → `blocked`.
- Completing applies `achievements_awarded`, `achievements_lost`, `achievements_awarded_by_choice[promptChoice-1]`, "(Item N)" in rewards → `itemDesigns` ("(Item gh-N)" targets another game's item, e.g. CS → GH), FH overlays. Other reward text is display-only. Undo reverts achievements, not item designs.
- Conclusion decisions: per prompt name in `ChoiceService` (GH/FC/FH/CS); GH2 data-driven `prompt_unlocks`. An option's id is what `promptChoice` stores and what picks the per-option `rewards` and `achievements_awarded_by_choice`: never renumber it. A new option gets a new id and its place in book order through an `options` array of ids (FC 100, CS QA1); quest `checks` (`100'==2`) must then cover the new ids.
- Looting a treasure: "(Item N)" in its English text (`lang/en` `treasures.{game}-{id}.name`) → `itemDesigns`, `achievements_from_treasures`, `treasures_to`. Unticking takes the achievement back, never the item design. Only a scenario's own `treasures` count as looted.
- `ScenarioCompletedService`: FC 106/107→112, 110–113→114 (held by a scenario completed at two or more "A Peril Averted"; undoing it hands 114 to another completed one); off for fh, gh2.

## Achievements

`achievements`: `gh.json` = gh, fc; `cs.json` holds the `PCS*` ones (GameData serves gh+cs together for gh, fc, cs, mp); own in gh2, fh; jotl none. Types `Global`, `Party`, `Campaign` (FH). `upgrades` + `count` = stacking stickers. `is_manual` added on the Achievements page, may reveal a side scenario (and is gained/lost with it) unless `unlocks_side_scenario: false` (FH `CITF`). Group gain replaces the current; default city rule (`GCRM`, `G2AUP`) auto-gained. `GTPE`/`G2TPE` (CS: manual `PCSAM`) enable enhancements.

## Rules per game

`services/SheetCalculations.js` holds the rules; the numbers live per game in `resources/js/games/{game}.json`:
- `decks`: event deck sizes, item design ranges, sheet unlock counts, FH boat (filled by `DeckFiller`).
- `prosperity`: thresholds, last item per level. `shop`: FH/JotL shop items, GH items in FH.
- `rules`: reputation prices, donations (GH2 Great Oak), FH morale → defense and calendar sections, difficulty tables, default city rule, enhancement-unlocking achievements.
- `enhancements`: base costs. `classEvents`. `sections` (gh2): GH2 sheet events, reputation achievements, sections.
Add new rules to the game's file. Games without own values copy GH's (jotl, cs prosperity/enhancements/rules); fc and mp fall back to GH in `GameData`. Every file has the same keys and scenario references resolve (`cypress/arch.test.js`).

## Characters, items, enhancements

- `characters` (own classes per file; `characterOrder`; `GameData.characters()` merges all): `perks[].cards` → attack modifier deck; `masteries`. Starters derive from `starting_group` (`GameData.startingClasses`: groups other than `_locked`/`_addon`; FC adds the starters of the campaign's Gloomhaven edition); GH2 personal quests flag `starting` for the opening deck. `character.game` = class origin, `sheet_game` = campaign game.
- `sheet.characterUnlocks`: Party page, personal quest (`PersonalQuestValidator`), Envelope X (`xResult`).
- A ticked personal quest goal unlocks its scenario; unticking never hides it again. Only abandoning does (`PersonalQuestValidator.lockScenarios`), and completed scenarios stay.
- Class events: `Sheet.addClassEvents(id, 'unlock'|'retire')` on unlock (Party checkbox, personal quest, adding a locked class, CS starting class) and retirement (`CharacterRepository.applyRetirement`); each once per class (`sheet.classEventsAdded`). Lists per class in `classEvents` (GH/FC/CS: unlock/retire, City + Road; GH2: unlock only; FH none).
- Item id `{game}-{number}` (fc → gh); `app.items` merges enabled games; shop = `calculateItems*` + `itemDesigns` + cross-game; `ItemAvailability` = stock − owned.
- `sheet.enhancements[classId][abilityCode]` (survives retirement); costs in `enhancements`, rules in `AbilityEnhancements.js`.

## Pages

`/story` draws `resources/svg/storylines/{game}.svg`; `/map` is hidden when the game has no map images (cs); `/party` → `PartyGh` (gh, fc) / `PartyGh2` / `PartyFh` / `PartyJotl` / `PartyCs`; `/buildings` is fh only. `pages/sections/` = marketing site.

## Game data

- Text in `lang/{locale}/*.js` by game-prefixed id; JSON holds structure.
- GH2 data is generated by scripts outside the repo: change the generator and regenerate rather than editing the output.
