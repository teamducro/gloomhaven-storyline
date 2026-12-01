import ScenarioRepository from "../repositories/ScenarioRepository";
import AchievementRepository from "../repositories/AchievementRepository";
import CompletionConfig from "../models/CompletionConfig";
import {Game} from "../models/Game";

// Forgotten Circles: GPOA x3 reveals 112, GPA x2 reveals 114.
const fcHandlers = {
    106: 'unlock_112',
    107: 'unlock_112',

    110: 'unlock_114',
    111: 'unlock_114',
    112: 'unlock_114',
    113: 'unlock_114'
};

class ScenarioCompletedService {
    // Read per call: the repositories caching this service outlive a game switch
    get scenarios() {
        return [Game.gh, Game.fc].includes(app.game) ? fcHandlers : {};
    }

    hasHandler(scenario) {
        return Boolean(this.scenarios[scenario.id]);
    }

    complete(scenario, complete = true) {
        if (this.hasHandler(scenario)) {
            if (complete) {
                this.handler(scenario).completion();
            } else {
                this.handler(scenario).rollback();
            }
        }
    }

    rollback(scenario) {
        return this.complete(scenario, false);
    }

    handler(scenario) {
        switch (this.scenarios[scenario.id]) {
            case 'unlock_112':
                return new CompletionConfig(() => {
                    // Reveal scenario 112 after GPOA is awarded 3x
                    if (this.achievementRepository.find('GPOA').count === 3) {
                        this.scenarioRepository.choose(scenario, 112);
                    }
                }, () => {
                    // Treasure 90 ends 107 with its own conclusion (section 75), so undoing 107 takes that piece back
                    if (!scenario.isComplete() && scenario.isTreasureUnlocked(90)) {
                        scenario.unlockTreasure(90, false);
                        this.scenarioRepository.processAchievementsFromTreasures(scenario, 90, false);
                    }
                    // Hide scenario 112 when undoing
                    if (this.achievementRepository.find('GPOA').count < 3) {
                        this.findScenariosWithChosenScenario(112).each((s) => {
                            this.scenarioRepository.choose(s, null);
                        });
                    }
                })
            case 'unlock_114':
                return new CompletionConfig(() => {
                    // Reveal scenario 114 once GPA is awarded twice (section 118); a third or fourth keeps it
                    if (this.achievementRepository.find('GPA').count >= 2) {
                        this.scenarioRepository.choose(scenario, 114);
                    }
                }, () => {
                    // Hide scenario 114 when undoing
                    if (this.achievementRepository.find('GPA').count < 2) {
                        this.findScenariosWithChosenScenario(114).each((s) => {
                            this.scenarioRepository.choose(s, null);
                        });
                        return;
                    }
                    // Still two or more: another completed scenario keeps 114 revealed
                    const holders = this.findScenariosWithChosenScenario(114).filter(s => s.isComplete());
                    const next = this.scenarioRepository.findMany([110, 111, 112, 113])
                        .first(s => s.id !== scenario.id && s.isComplete());
                    if (holders.isEmpty() && next) {
                        this.scenarioRepository.choose(next, 114);
                    }
                })
        }

        return undefined;
    }

    findScenariosWithChosenScenario(id) {
        return this.scenarioRepository.whereKeyValue('_choice', id);
    }

    get scenarioRepository() {
        return this._scenarioRepository || (this._scenarioRepository = new ScenarioRepository);
    }

    get achievementRepository() {
        return this._achievementRepository || (this._achievementRepository = new AchievementRepository);
    }
}

export default ScenarioCompletedService;
