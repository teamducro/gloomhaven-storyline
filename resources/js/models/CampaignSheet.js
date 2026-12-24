import Storable from './Storable'
import Character from "./Character";
import BaseSheet from "./BaseSheet";
import DeckFiller from "../services/DeckFiller";
import CharacterRepository from "../repositories/CharacterRepository";
import BuildingRepository from "../repositories/BuildingRepository";
import SheetCalculations from "../services/SheetCalculations";
import ModifierCard from "./ModifierCard";
import UsesTranslations from "./UsesTranslations";

class CampaignSheet extends BaseSheet {

    constructor(data = {}) {
        super(data);

        // Sheet fields
        // New campaigns start with the printed calendar sections (fh.json rules), players can add and remove them.
        this.calendar = data.calendar || {week: 0, sections: _.cloneDeep(this.gameData.campaignRule('fh', 'calendarSections'))};
        this.checks = {...data.checks};
        this.perks = {...data.perks};
        this.perkDescriptions = [];
        this.morale = data.morale || 0;
        this.resources = data.resources || {};
        this.soldiers = data.soldiers ?? 4;
        this.totalDefense = data.totalDefense || 0;
        this.summerRoad = {...data.summerRoad};
        this.summerOutpost = {...data.summerOutpost};
        this.winterRoad = {...data.winterRoad};
        this.winterOutpost = {...data.winterOutpost};
        this.boat = {...data.boat};
        this.recipes = {...data.recipes};

        this.translationKey = '';
        this.characterRepository = new CharacterRepository;
        this.buildingRepository = new BuildingRepository;

        this.fieldsToStore = {
            version: 'version',
            hash: 'hash',

            // Sheet fields
            calendar: {'calendar': {week: 0, sections: _.cloneDeep(this.gameData.campaignRule('fh', 'calendarSections'))}},
            checks: {'checks': {}},
            perks: {'perks': {}},
            morale: 'morale',
            resources: {'resources': {}},
            soldiers: 'soldiers',
            inspiration: 'inspiration',
            totalDefense: 'totalDefense',
            prosperityIndex: 'prosperityIndex',
            summerRoad: {'summerRoad': {}},
            summerOutpost: {'summerOutpost': {}},
            winterRoad: {'winterRoad': {}},
            winterOutpost: {'winterOutpost': {}},
            boat: {'boat': {}},
            notes: {'notes': ''},
            deckOrder: {'deckOrder': {}},
            unlocks: {'unlocks': {}},
            scenarioLevel: 'scenarioLevel',
            eventHistory: {'eventHistory': []},

            // Items
            itemDesigns: {'itemDesigns': {}},
            crossGameItemsEnabled: 'crossGameItemsEnabled',
            crossGameItems: {'crossGameItems': {}},
            removedItems: {'removedItems': {}},
            ignoreItemStock: 'ignoreItemStock',
            recipes: {'recipes': {}},

            // Characters
            characterUnlocks: {'characterUnlocks': {}},
            characters: {'characters': {}},
            archivedCharacters: {'archivedCharacters': {}},
            hidePersonalQuests: 'hidePersonalQuests',

            enhancementsEnabled: 'enhancementsEnabled',
            enhancements: {'enhancements': {}},
        };

        this.read();
    }

    get effectiveProsperityIndex() {
        return this.prosperityIndex;
    }

    readGameData() {
        const data = this.gameData.townGuard(this.game);

        this.perkDescriptions = ModifierCard.convertPerks(data.perks, 'town-guard');
    }

    fillBlanksFH() {
        for (let i = 0; i <= 44; i++) {
            this.checks[i] = this.checks[i] || false;
        }

        const decks = this.gameData.decks(this.game);

        ['summerRoad', 'summerOutpost', 'winterRoad', 'winterOutpost', 'boat'].forEach((deck) => {
            this[deck] = DeckFiller.fill(this[deck], decks[deck]);
        });

        this.itemDesigns = DeckFiller.fill(this.itemDesigns, decks.itemDesigns);

        this.perkDescriptions.forEach((perk, index) => {
            perk.desc = this.$tPrefix('town_guard_perks.' + index);
            for (let i = 0; i < perk.count; i++) {
                this.perks[index] = this.perks[index] || [];
                this.perks[index][i] = this.perks[index][i] || false;
            }
        })
    }

    // Frosthaven classes add no events when unlocked or retired.
    addClassEvents() {
    }

    resetCrossGameItems() {
        this.crossGameItems = {
            gh: {},
            jotl: {},
            cs: {}
        }
    }

    fillDefaultCrossGameItems() {
        if (_.isEmpty(this.crossGameItems)) {
            this.resetCrossGameItems();
        }
        else if (typeof this.crossGameItems['gh'] !== 'object') {
            this.resetCrossGameItems();

            // Check if any characters have some cross-game items that should transfer over
            collect(this.characters).each((character) => {
                collect(character.items).each((available, itemId) => {
                    const splitIndex = itemId.indexOf('-');
                    const itemGame = itemId.substring(0, splitIndex);
                    if (itemGame !== 'fh') {
                        const itemNumber = itemId.slice(splitIndex + 1)
                        this.crossGameItems[itemGame][itemNumber] = true;
                    }
                });
            });
        }

        // Fill cross game items from unlocked buildings
        SheetCalculations.methods.calculateCrossGhItems(this.buildingRepository)
            .forEach((itemId) => {
                this.crossGameItems.gh[itemId] = this.crossGameItems.gh[itemId] || false;
            });
    }

    read() {
        Storable.read.call(this);

        this.translationKey = 'campaign_sheet.' + this.game;
        this.readGameData();
        this.fillBlanksFH();
        this.fillCharacterUnlocks();
        Character.fillSheetRelations(this);
        this.fillDefaultCrossGameItems();
    }

    valuesToStore() {
        const values = Storable.valuesToStore.call(this);
        values.checks = _.pickBy({...this.checks});
        values.perks = collect({...this.perks}).map(perks => (perks || []).filter(v => v)).filter(v => v.length).all();
        values.summerRoad = _.pickBy({...this.summerRoad});
        values.summerOutpost = _.pickBy({...this.summerOutpost});
        values.winterRoad = _.pickBy({...this.winterRoad});
        values.winterOutpost = _.pickBy({...this.winterOutpost});
        values.itemDesigns = _.pickBy({...this.itemDesigns});
        values.recipes = _.pickBy({...this.recipes});

        return this.withSharedValues(values);
    }

    // Weeks 1-10 are summer, 11-20 winter
    static isSummerWeek(week) {
        const remainder = week % 20;
        return remainder > 0 && remainder <= 10;
    }

    // calendar.week is the number of crossed off weeks, so the current week is the next one
    isSummer() {
        return CampaignSheet.isSummerWeek(this.calendar.week + 1);
    }

    // The key used in local storage
    key() {
        return 'campaign-' + this.game;
    }
}

Object.assign(CampaignSheet.prototype, UsesTranslations);

export default CampaignSheet;
