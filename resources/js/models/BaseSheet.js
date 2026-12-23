import Storable from "./Storable";
import Versionable from "./Versionable";
import DrawsEvents from "./DrawsEvents";
import GameData from "../services/GameData";

// `extends` runs while modules load, so this file only imports modules outside any import cycle.
class BaseSheet {

    static make(game) {
        return new this({game});
    }

    constructor(data = {}) {
        this.version = data.version;
        this.hash = data.hash;

        this.inspiration = data.inspiration || 0;
        this.prosperityIndex = data.prosperityIndex || 1;
        this.notes = data.notes || '';
        // Event deck card ids top to bottom, per card type.
        this.deckOrder = {...data.deckOrder};
        this.unlocks = {...data.unlocks};
        this.scenarioLevel = data.scenarioLevel || 0;

        // Drawn event cards: [{card: 'C-12' or 'SO-12', choice: 'A', removed: false, date: ISO string}]
        this.eventHistory = [...(data.eventHistory || [])];

        // Items
        this.itemDesigns = {...data.itemDesigns};
        this.crossGameItemsEnabled = data.crossGameItemsEnabled || false;
        this.crossGameItems = {...data.crossGameItems};
        // Item id => count removed from the game, e.g. sacrificed in a scenario.
        this.removedItems = {...data.removedItems};
        // Any number of characters can own the same item, for parties of 5+.
        this.ignoreItemStock = data.ignoreItemStock || false;

        // Characters
        this.characterUnlocks = {...data.characterUnlocks};
        this.characters = {...data.characters};
        this.archivedCharacters = {...data.archivedCharacters};
        this.hidePersonalQuests = data.hidePersonalQuests || false;

        // Ability enhancements, keyed by character class id so they survive retirement.
        this.enhancementsEnabled = data.enhancementsEnabled || false;
        this.enhancements = {...data.enhancements};

        this.game = data.game;
        this.gameData = new GameData();
    }

    fillCharacterUnlocks() {
        // Ensures character order is reloaded, needed to reveal hidden characters
        this._characterOrder = undefined;

        const characterOrder = this.characterRepository.ids(this.game);
        for (const i in characterOrder) {
            const id = characterOrder[i];
            if (id) {
                this.characterUnlocks[id] = this.starterCharacters.includes(id)
                    ? true
                    : (this.characterUnlocks[id] || this.characterUnlocks[i] || false);
            }
        }

        // Remove old character unlocks from party sheet, keys are ids now.
        // Hidden classes are kept, so switching games or editions doesn't lose their unlocks.
        const allCharacters = this.characterRepository.gameData.characters();
        this.characterUnlocks = _.each(this.characterUnlocks, (characterUnlock, id) => {
            if (!(id in allCharacters)) {
                delete this.characterUnlocks[id];
            }
        });
    }

    // Assigned last by each sheet: a key Storable.valuesToStore dropped is re-added at the end, which the hash depends on.
    withSharedValues(values) {
        values.unlocks = _.pickBy({...this.unlocks});
        values.characterUnlocks = _.pickBy({...this.characterUnlocks});
        values.characters = {
            ...collect({...this.characters}).mapWithKeys(character => [character.uuid, character.id]).all(),
            ...this.unknownCharacters,
        };
        values.archivedCharacters = {
            ...collect({...this.archivedCharacters}).mapWithKeys(character => [character.uuid, character.id]).all(),
            ...this.unknownArchivedCharacters,
        };
        values.enhancements = collect({...this.enhancements}).map(perAbility =>
            collect(perAbility).filter(list => list.length).all()
        ).filter(perAbility => Object.keys(perAbility).length).all();

        // Left out while unset, so adding these fields doesn't change existing campaigns' sync hash.
        if (!Object.keys(values.enhancements).length) {
            delete values.enhancements;
        }
        if (!values.enhancementsEnabled) {
            delete values.enhancementsEnabled;
        }
        if (!Object.keys(values.deckOrder || {}).length) {
            delete values.deckOrder;
        }
        if (!Object.keys(values.removedItems || {}).length) {
            delete values.removedItems;
        }
        if (!values.hidePersonalQuests) {
            delete values.hidePersonalQuests;
        }

        return values;
    }

    get starterCharacters() {
        return this.gameData.startingClasses(this.game, this.characterRepository.sheetRepository.gloomhavenGame());
    }

    get characterOrder() {
        if (this._characterOrder) {
            return this._characterOrder;
        }

        const characterOrder = this.characterRepository.ids(this.game);
        this._characterOrder = _.invert(_.uniq([...this.starterCharacters, ...characterOrder]));

        return this._characterOrder;
    }
}

Object.assign(BaseSheet.prototype, Versionable, DrawsEvents);

export default BaseSheet;
