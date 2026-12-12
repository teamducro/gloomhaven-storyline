import Character from "../models/Character";
import {v4 as uuidv4} from 'uuid';
import GameData from "../services/GameData";
import SheetRepository from "./SheetRepository";
import {Game} from "../models/Game";
import PersonalQuest from "../models/PersonalQuest";
import PersonalQuestValidator from "../validators/PersonalQuestValidator";

export default class CharacterRepository {

    get(game) {
        const characters = collect(this.gameData.characters(game));
        return this.checkHiddenCharacters(characters);
    }

    ids(game) {
        const order = this.gameData.characterOrder(game);
        return this.get().keys().toArray().sort((a, b) => {
            return order.indexOf(a) - order.indexOf(b);
        });
    }

    checkHiddenCharacters(characters) {
        const data = this.sheetRepository.data("gh");

        // Check Envelope X solution before Bladeswarm is available
        if (data?.xResult?.toLowerCase() !== 'bladeswarm') {
            characters.forget("BS");
        }

        // Hide characters from inactive games. Only classes of the campaign's Gloomhaven edition are playable, in every game,
        // unless the campaign allows both editions. Turning off gh hides both editions.
        const games = [app.game, ...app.enabledGames].filter(game => game !== Game.gh && game !== Game.gh2);
        if ([Game.gh, Game.gh2].includes(app.game) || app.enabledGames.includes(Game.gh)) {
            games.push(...this.sheetRepository.gloomhavenClassGames());
        }
        characters = characters.values().whereIn('game', games);

        return characters.keyBy('id');
    }

    // With both Gloomhaven editions allowed, a class in both pairs by id (BR ↔ BR2): campaign edition's id → other edition's id.
    // Pairs come from the visible classes, so a class whose twin is hidden (Bladeswarm) stays on its own.
    editionPairs() {
        if (!this.sheetRepository.data(Game.gh)?.bothEditions) {
            return {};
        }

        const characters = this.get();
        const isGh2 = this.sheetRepository.gloomhavenGame() === Game.gh2;
        return characters
            .filter(character => character.game === Game.gh && characters.get(character.id + '2')?.game === Game.gh2)
            .mapWithKeys(character => isGh2 ? [character.id + '2', character.id] : [character.id, character.id + '2'])
            .all();
    }

    // The listed id (campaign's edition) of a class, for either edition's id
    campaignEditionId(id) {
        return _.findKey(this.editionPairs(), other => other === id) || id;
    }

    // The other edition's id of a class in both editions, for either edition's id
    otherEditionId(id) {
        const pairs = this.editionPairs();
        return pairs[id] || _.findKey(pairs, other => other === id);
    }

    // One class per party, whichever edition
    partyHasClass(sheet, id) {
        const listed = this.campaignEditionId(id);
        return [listed, this.editionPairs()[listed]].some(classId => classId && this.partyHasCharacter(sheet, classId));
    }

    partyHasCharacter(sheet, id) {
        for (const uuid in sheet.characters) {
            if (sheet.characters[uuid].id === id) {
                return true;
            }
        }

        return false;
    }

    createCharacter(sheet, id) {
        if (!this.partyHasCharacter(sheet, id)) {
            const uuid = uuidv4();
            const character = Character.make(uuid, sheet.game, id);
            sheet.characters[uuid] = character;
            sheet.store();
            character.store();

            return character;
        }
    }

    // Pro campaigns archive a retired or abandoned character, it can be restored or removed later.
    archiveCharacter(sheet, character) {
        if (character.uuid in sheet.characters && !(character.uuid in sheet.archivedCharacters)) {
            sheet.archivedCharacters[character.uuid] = character;
            delete sheet.characters[character.uuid];
            sheet.store();
        }
    }

    restoreCharacter(sheet, character) {
        if (character.uuid in sheet.archivedCharacters && !(character.uuid in sheet.characters)) {
            sheet.characters[character.uuid] = character;
            delete sheet.archivedCharacters[character.uuid];
            sheet.store();
        }
    }

    // Retiring adds the class's retirement events and keeps its quest's scenarios.
    // Pro campaigns archive the character, local campaigns remove it.
    retireCharacter(sheet, character, archive) {
        app.diary.mark({t: 'retired', s: character.uuid, n: character.name, c: character.id, v: true});
        this.applyRetirement(sheet, character);
        this.archiveOrRemove(sheet, character, archive);
    }

    // Abandoning adds no events and locks the scenarios its personal quest unlocked again; completed ones stay (FAQ 3.2).
    abandonCharacter(sheet, character, archive) {
        app.diary.mark({t: 'abandoned', s: character.uuid, n: character.name, c: character.id, v: true});
        if (character.quest instanceof PersonalQuest) {
            new PersonalQuestValidator().lockScenarios(character.quest, sheet);
            character.quest.resetProgress();
            character.store();
        }
        this.archiveOrRemove(sheet, character, archive);
    }

    removeCharacter(sheet, character) {
        delete sheet.characters[character.uuid];
        delete sheet.archivedCharacters[character.uuid];
        character.delete();
        sheet.store();
    }

    archiveOrRemove(sheet, character, archive) {
        if (archive) {
            this.archiveCharacter(sheet, character);
        } else {
            this.removeCharacter(sheet, character);
        }
    }

    applyRetirement(sheet, character) {
        sheet.addClassEvents(this.campaignEditionId(character.id), 'retire');
        // GH2e campaign sheet unlock: the first retirement reads section 68.4.
        if (sheet.game === Game.gh2) {
            sheet.unlocks[this.gameData.sectionsGh2().firstRetirementUnlock] = true;
        }
    }

    get sheetRepository() {
        return this._sheetRepository || (this._sheetRepository = new SheetRepository());
    }

    get gameData() {
        return this._gameData || (this._gameData = new GameData());
    }
}
