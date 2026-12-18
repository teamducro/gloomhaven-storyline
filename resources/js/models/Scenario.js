import {ScenarioState} from "./ScenarioState";
import Storable from './Storable'
import Card from "./Card";
import ScenarioRepository from "../repositories/ScenarioRepository";
import ItemTextParser from "../services/ItemTextParser";
import UsesTranslations from "./UsesTranslations";
import {Requirement} from "./Requirement";
import Versionable from "./Versionable";
import {Game} from "./Game";
import {markRaw} from "vue";

class Scenario {

    constructor(data) {
        this.id = data.id;
        this.version = data.version;
        this.hash = data.hash;
        // gh2 variants (e.g. 23A) use an integer id but keep their printed number.
        this.displayId = data.number || this.id;
        this.number = `#${this.displayId}`;
        this.root = data.root || false;
        this._name = data.name;
        this._coordinates = markRaw(data.coordinates || {});
        this.is_side = data.is_side || false;
        this.complexity = data.complexity || 0;
        this.solo = data.solo || null;
        this.requires_event = data.requires_event || null;
        this.pages = data.pages || [];
        this.requirements = data.requirements || "";
        this.quests = data.quests || [];
        this.cards = collect(data.cards).map((card) => new Card(card, data.game));
        this.chapter_id = data.chapter_id;
        this.chapter_name = null;
        this.region_ids = data.region_ids || [];
        this.regions = null;
        this.choices = data.choices;
        this._choice = null;
        this.hasChoices = typeof data.choices !== 'undefined';
        this._state = ScenarioState.hidden;
        this.notes = "";
        this._faq = markRaw(collect(data.faq));
        this._conclusionFaq = markRaw(collect(data.conclusion_faq));
        this.links_to = markRaw(collect(data.links_to));
        this.linked_from = markRaw(collect(data.linked_from));
        this.coupled = data.coupled;
        this.unlocked = data.unlocked || [];
        this.required_by = markRaw(collect(data.required_by));
        this.blocks_on = markRaw(collect(data.blocks_on));
        this.treasures = data.treasures || [];
        this.monsters = data.monsters || [];
        this.treasures_from = markRaw(collect(data.treasures_from));
        this.treasures_to = markRaw(collect(data.treasures_to));
        this.loot = markRaw(data.loot || {});
        this.random_item_treasure = false;
        this.unlockedTreasures = [];
        this.achievements_from_treasures = markRaw(collect(data.achievements_from_treasures));
        this._rewards = markRaw(collect(data.rewards));
        this.perk_reward = data.perk_reward || 0;
        this._achievements_awarded = markRaw(collect(data.achievements_awarded));
        this.achievements_awarded_by_choice = markRaw(collect(data.achievements_awarded_by_choice));
        this.achievements_lost = markRaw(collect(data.achievements_lost));
        this.prompt = data.prompt;
        this.prompt_unlocks = data.prompt_unlocks;
        this._promptChoice = null;
        this.hasPrompt = typeof data.prompt !== 'undefined';
        this.has_boss = data.has_boss || false;
        this.game = data.game;
        this.translationKey = `scenarios.${this.game}-${this.id}`;

        this.fieldsToStore = {
            "version": "version",
            "hash": "hash",
            "state": "_state",
            "choice": "_choice",
            "promptChoice": "_promptChoice",
            "notes": "notes",
            "treasures": {"unlockedTreasures": this.unlockedTreasures},
            "random_item_treasure": "random_item_treasure",
        };

        this.read();
    }

    isHidden() {
        return this.state === ScenarioState.hidden;
    }

    isVisible() {
        return this.state !== ScenarioState.hidden;
    }

    isComplete() {
        return this.state === ScenarioState.complete;
    }

    isIncomplete() {
        return this.state === ScenarioState.incomplete;
    }

    isBlocked() {
        return this.state === ScenarioState.blocked;
    }

    isRequired() {
        return this.state === ScenarioState.required;
    }

    isRequiredBy(requirement) {
        return this.getCompleteRequirements().includes(requirement);
    }

    getCompleteRequirements() {
        let requirements = [];

        this.required_by.each((requirement) => {
            requirements = requirements.concat(requirement.complete || []);
        });

        return requirements;
    }

    set state(state) {
        if (this._state === state) {
            return;
        }
        this._state = state;
        this.store();
    }

    get state() {
        return this._state;
    }

    set choice(choice) {
        if (this._choice === choice) {
            return;
        }
        this._choice = choice;
        this.store();
    }

    get choice() {
        return this._choice;
    }

    set promptChoice(choice) {
        if (this._promptChoice === choice) {
            return;
        }
        this._promptChoice = choice;
        this.store();
    }

    get promptChoice() {
        return this._promptChoice;
    }

    get name() {
        return this.$tPrefix('name');
    }

    unlockTreasure(id, unlock = true) {
        if (!unlock) {
            return this.lockTreasure(id);
        }

        if (!this.treasures.includes(id) || this.isTreasureUnlocked(id)) {
            return;
        }

        this.unlockedTreasures.push(id);
        this.store();
    }

    lockTreasure(id) {
        if (!this.treasures.includes(id) || !this.isTreasureUnlocked(id)) {
            return;
        }

        this.unlockedTreasures.splice(this.unlockedTreasures.indexOf(id), 1);
        this.store();
    }

    isTreasureUnlocked(id) {
        return this.unlockedTreasures.indexOf(id) >= 0
    }

    inRegion(id) {
        return this.region_ids.indexOf(id) >= 0
    }

    get missedTreasures() {
        return this.isComplete() && this.treasures.length > this.lootedTreasures.length;
    }

    get lootedAllTreasures() {
        return this.treasures.length > 0 && this.treasures.length === this.lootedTreasures.length;
    }

    // A campaign may still hold a treasure that has since moved to another scenario
    get lootedTreasures() {
        return this.unlockedTreasures.filter(id => this.treasures.includes(id));
    }

    hasCard() {
        return this.cards.count() > 0;
    }

    get coordinates() {
        if (this.hasMultipleLocations()) {
            const from = this.scenarioRepository.prevScenarios(this).first()?.id ?? this.linked_from.first();
            return this._coordinates[from];
        } else {
            return this._coordinates;
        }
    }

    hasMultipleLocations() {
        return Object.keys(this._coordinates).includes(String(this.linked_from.first()));
    }

    hasManualRequirement() {
        return (this.required_by).some((condition) => {
            return (condition.complete || []).some((requirement) => Requirement.manuallyUnlock(requirement));
        });
    }

    // Games whose stickers also ship as {name}@2x.webp
    hasRetinaSticker() {
        return [Game.gh, Game.fh].includes(this.game);
    }

    image() {
        let sticker = '/img/scenarios/' + this.game + '/' + this.id + (this.isComplete() ? '_c' : '') + '.png'

        // Multiple scenarios on the same sticker
        if (this.coupled && this.isBlocked()) {
            if (this.scenarioRepository.find(this.coupled)?.isComplete()) {
                sticker = '/img/scenarios/' + this.game + '/' + this.coupled + (this.isComplete() ? '_c' : '') + '.png'
            }
        }

        // Scenarios with a different location based on the prior scenario
        if (this.hasMultipleLocations()) {
            const from = this.scenarioRepository.prevScenarios(this)?.first()?.id;
            if (from) {
                sticker = '/img/scenarios/' + this.game + '/' + this.id + '_' + from + (this.isComplete() ? '_c' : '') + '.png'
            }
        }

        return sticker;
    }

    get rewards() {
        let rewards = collect();

        if (typeof this._rewards.first() === 'string') {
            rewards = this._rewards;
        } else if (Array.isArray(this._rewards.first()) && this.promptChoice) {
            rewards = collect(this._rewards.get(this.promptChoice - 1));
        }

        return rewards;
    }

    get translatedRewards() {
        if (typeof this._rewards.first() === 'string') {
            return this.$tPrefix('rewards');
        } else if (Array.isArray(this._rewards.first()) && this.promptChoice) {
            return this.$tPrefix(`rewards.${this.promptChoice - 1}`);
        }

        return '';
    }

    get translatedFaq() {
        return this._faq.isNotEmpty() ? this.$tPrefix('faq') : '';
    }

    get translatedConclusionFaq() {
        return this._conclusionFaq.isNotEmpty() ? this.$tPrefix('conclusion_faq') : '';
    }

    get achievements_awarded() {
        let achievements = this._achievements_awarded;

        if (this.achievements_awarded_by_choice.isNotEmpty() && this.promptChoice) {
            achievements = achievements.merge(this.achievements_awarded_by_choice.get(this.promptChoice - 1) || []);
        }

        return achievements;
    }

    rewardItems() {
        let items = collect();

        this.rewards.each(reward => {
            items = items.merge((new ItemTextParser()).ids(reward).items);
        });

        return items;
    }

    compatibleWithVirtualBoard() {
        // The board only has GH 1-95 and FC 96-115
        return ["gh", "fc"].includes(this.game) && this.id <= 115;
    }

    get scenarioRepository() {
        return this._scenarioRepository || (this._scenarioRepository = new ScenarioRepository);
    }

    key() {
        return 'scenario-' + this.game + '-' + this.id;
    }

}

Object.assign(Scenario.prototype, Storable);
Object.assign(Scenario.prototype, {parentStore: Storable.store});
Object.assign(Scenario.prototype, UsesTranslations);
Object.assign(Scenario.prototype, Versionable);

export default Scenario
