import Card from "./Card";
import UsesTranslations from "./UsesTranslations";

class PersonalQuest {

    constructor(data, game, campaignGame) {
        this.id = data.id;
        this.number = '#' + String(data.id).padStart(3, '0');
        this._name = data.name;
        this.character_unlock = data.character_unlock;
        this.events_on_choose = data.events_on_choose || [];
        this.starting = data.starting || false;
        this.building_unlocks = data.building_unlocks;
        this._unlock = data.unlock;
        this.requiredBuildingLevel = data.required_building_level;
        this.requiredProsperity = data.required_prosperity;
        // Deep copy: progress is mutated in place and the imported JSON is shared by every instance
        // A goal with `games` only applies in those campaigns (ConQuests' chaos demons exist in GH2 and FH); it's last, so stored indexes don't shift
        this.progress = _.cloneDeep(data.progress).filter(part => !part.games || part.games.includes(campaignGame));
        this.card = new Card('Q-' + this.id, game);
        // Store already unlocked building so that subsequent validations don't unlock the alt. building
        this.unlockedBuilding = data.unlockedBuilding;
        this._game = game;
        this.translationKey = `personal_quests.${this.game}-${this.id}`;

        // Printed card number, e.g. "ConQuests 01"
        if (game === 'cq') {
            this.number = 'ConQuests ' + data.id.slice(2);
            this.card.label = this.number;
        }
    }

    get name() {
        return this.$tPrefix('name');
    }

    get unlock() {
        return this.$tPrefix('unlock');
    }

    get translatedProgress() {
        return this.$tPrefix('progress');
    }

    get game() {
        // FC uses GH PQ
        return this._game === 'fc' ? 'gh' : this._game;
    }

    applyProgress(progress = []) {
        for (const key in progress) {
            if (!this.progress[key]) {
                continue;
            }
            const current = this.progress[key].value;
            // Data length wins: quests may have gained checkboxes since progress was stored
            this.progress[key].value = Array.isArray(current) && Array.isArray(progress[key])
                ? current.map((_value, index) => progress[key][index] || 0)
                : _.clone(progress[key]);
        }
    }

    // For when removing a personal quest (otherwise the next character to select it will inherit the old progress)
    resetProgress() {
        for (const key in this.progress) {
            if (Array.isArray(this.progress[key].value)) {
                this.progress[key].value = Array(this.progress[key].value.length).fill(0);
            } else {
                this.progress[key].value = 0;
            }
        }
        this.unlockedBuilding = undefined;
    }

    valuesToStore() {
        return {
            id: this.id,
            game: this.game,
            progress: _.clone(collect(this.progress).pluck('value').toArray()),
            unlockedBuilding: this.unlockedBuilding,
        };
    }
}

Object.assign(PersonalQuest.prototype, UsesTranslations);

export default PersonalQuest;
