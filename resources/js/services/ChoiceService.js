import PromptConfig from "../models/PromptConfig";
import ScenarioRepository from "../repositories/ScenarioRepository";
import AchievementRepository from "../repositories/AchievementRepository";
import {ScenarioState} from "../models/ScenarioState";

// How many options a prompt offers (2 unless listed); a list holds the option ids in book order.
const promptOptions = {
    merchantsBay: 3, floodedCrypt: 3, bloodyWar: 3, mindtheifsWill: 3, embellismentsCompleted: 3, cratesLooted: 4,
    episodesOvercome: 5, wagonsEscaped: 5, startingMorale: 6, pylonsDestroyed: 7,
    // 1 and 4–6: all enemies killed, gain one item (section 36); 2 and 3: the secret library, gain one set (section 80)
    shiftingGears: [1, 4, 5, 6, 2, 3],
    // Two kills keep one of the two items: option 2 the hammer, option 4 the gloves
    capstoneTest: [1, 2, 4, 3],
};

// The choice an option stores on the scenario, as `choose` takes it (a number or a string are stored values, don't unify them).
// Options without an entry leave the choice alone.
const optionUnlocks = {
    merchantsBay: {1: '102,103', 2: 102, 3: 103},
    shiftingGears: {2: '106,107', 3: '106,107'},
    aftershocks: {1: 104, 2: '104,105'},
    algoxAltercation: {1: '6,7,8', 2: '5,7,8'},
    finalNegotiation: {1: 59, 2: 58},
    acceptTheAscension: {1: null, 2: 77},
};

class ChoiceService {
    scenarioRepository = new ScenarioRepository();
    achievementRepository = new AchievementRepository();

    getPromptConfig(scenario) {
        if (!scenario.prompt) {
            return undefined;
        }

        // Data-driven prompts (gh2) have one option per prompt_unlocks entry
        const options = scenario.prompt_unlocks?.length ?? promptOptions[scenario.prompt] ?? 2;

        return new PromptConfig(scenario, {
            options: Array.isArray(options) ? options.map(id => ({id, text: `prompts.${scenario.prompt}.${id}`})) : options,
            // The dragon prompt is shown after completion, so only one of the achievements is required to show it, the other is awarded after it.
            show: scenario.prompt !== 'dragon' || ['PTDC', 'PTDT'].some(id => this.achievementRepository.find(id).awarded),
            callback: value => {
                this.applyOption(scenario, value);
                this.setChoice(scenario, value);
            },
        });
    }

    setChoice(scenario, value) {
        this.findScenariosWithChoice(scenario.prompt).each(s => s.promptChoice = value);

        if (value !== null) {
            this.scenarioRepository.changeState(scenario, ScenarioState.complete);
        }
    }

    findScenariosWithChoice(id) {
        return this.scenarioRepository.where(s => s.prompt === id);
    }

    applyOption(scenario, value) {
        if (scenario.prompt === 'dragon') {
            // Old share links pass the option as a string, the oldest by its former name
            [1, '1', 'dragonChoice1'].includes(value) ? this.achievementRepository.gain('GTDA') : this.achievementRepository.lose('GTDA');
            return;
        }

        if (scenario.prompt_unlocks) {
            // A reset leaves hiding the targets to the validator, as a target may have another completed parent.
            this.scenarioRepository.choose(scenario, value ? scenario.prompt_unlocks[value - 1].join(',') || null : null);
            return;
        }

        const unlocks = optionUnlocks[scenario.prompt];
        if (!unlocks) {
            return;
        }

        if (value) {
            // Old share links pass the option as a string and set the choice separately
            if (typeof value === 'number' && value in unlocks) {
                this.scenarioRepository.choose(scenario, unlocks[value]);
            }
        // Of the shifting gears options only 2 and 3 unlocked something
        } else if (scenario.prompt !== 'shiftingGears' || [2, 3].includes(scenario.promptChoice)) {
            this.scenarioRepository.choose(scenario, null);
            scenario.choices.forEach(id => this.scenarioRepository.setHidden(id));
        }
    }
}

export default ChoiceService;
