import PromptConfig from "../models/PromptConfig";
import ScenarioRepository from "../repositories/ScenarioRepository";
import AchievementRepository from "../repositories/AchievementRepository";
import {ScenarioState} from "../models/ScenarioState";

class ChoiceService {
    constructor() {
    }

    getPromptConfig(scenario) {
        if (!scenario.prompt) {
            return undefined;
        }

        // Data-driven prompts (gh2): option n unlocks prompt_unlocks[n - 1].
        if (scenario.prompt_unlocks) {
            return new PromptConfig(scenario, {
                options: scenario.prompt_unlocks.length,
                callback: (value) => {
                    if (value) {
                        this.scenarioRepository.choose(scenario, scenario.prompt_unlocks[value - 1].join(',') || null);
                    } else {
                        // reset; the validator hides the targets, as a target may have another completed parent
                        this.scenarioRepository.choose(scenario, null);
                    }
                    this.setChoice(scenario, value);
                }
            });
        }

        switch (scenario.prompt) {
            case 'dragon':
                let drakesCommand = this.achievementRepository.find('PTDC');
                let drakesTreasure = this.achievementRepository.find('PTDT');

                return new PromptConfig(scenario, {
                    options: 2,
                    // The prompt is shown after completion, so only one of the achievements is required to show the prompt, the other achievement is awarded after the prompt.
                    show: drakesCommand.awarded || drakesTreasure.awarded,
                    callback: (value) => {
                        if (value === 1) {
                            this.achievementRepository.gain('GTDA');
                        } else {
                            this.achievementRepository.lose('GTDA');
                        }
                        this.setChoice(scenario, value);
                    }
                });

            case 'merchantsBay':
                return new PromptConfig(scenario, {
                    options: 3,
                    callback: (value) => {
                        if (value) {
                            if (value === 1) {
                                this.scenarioRepository.choose(scenario, '102,103');
                            }
                            if (value === 2) {
                                this.scenarioRepository.choose(scenario, 102);
                            }
                            if (value === 3) {
                                this.scenarioRepository.choose(scenario, 103);
                            }
                        } else {
                            // reset
                            this.scenarioRepository.choose(scenario, null);
                            this.scenarioRepository.setHidden(102);
                            this.scenarioRepository.setHidden(103);
                        }

                        this.setChoice(scenario, value);
                    }
                });

            case 'shiftingGears':
                // Option 1 and 4–6: all enemies killed, gain one item (section 36); 2 and 3: the secret library, gain one set (section 80)
                return new PromptConfig(scenario, {
                    options: [1, 4, 5, 6, 2, 3].map(id => ({id, text: `prompts.shiftingGears.${id}`})),
                    callback: (value) => {
                        if (value) {
                            if ([2, 3].includes(value)) {
                                this.scenarioRepository.choose(scenario, '106,107');
                            }
                        } else {
                            // reset
                            if ([2, 3].includes(scenario.promptChoice)) {
                                this.scenarioRepository.choose(scenario, null);
                                this.scenarioRepository.setHidden(106);
                                this.scenarioRepository.setHidden(107);
                            }
                        }

                        this.setChoice(scenario, value);
                    }
                });

            case 'floodedCrypt':
                return new PromptConfig(scenario, {
                    options: 3,
                    callback: (value) => {
                        this.setChoice(scenario, value);
                    }
                });

            case 'aftershocks':
                return new PromptConfig(scenario, {
                    options: 2,
                    callback: (value) => {
                        if (value) {
                            if (value === 1) {
                                this.scenarioRepository.choose(scenario, 104);
                            }
                            if (value === 2) {
                                this.scenarioRepository.choose(scenario, '104,105');
                            }
                        } else {
                            // reset
                            this.scenarioRepository.choose(scenario, null);
                            this.scenarioRepository.setHidden(104);
                            this.scenarioRepository.setHidden(105);
                        }

                        this.setChoice(scenario, value);
                    }
                });

            case 'bloodyWar':
                return new PromptConfig(scenario, {
                    options: 3,
                    callback: (value) => {
                        this.setChoice(scenario, value);
                    }
                });

            case 'capstoneTest':
                // Two kills keep one of the two items: option 2 the hammer, option 4 the gloves
                return new PromptConfig(scenario, {
                    options: [1, 2, 4, 3].map(id => ({id, text: `prompts.capstoneTest.${id}`})),
                    callback: (value) => {
                        this.setChoice(scenario, value);
                    }
                });

            case 'algoxAltercation':
                return new PromptConfig(scenario, {
                    options: 2,
                    callback: (value) => {
                        if (value) {
                            if (value === 1) {
                                this.scenarioRepository.choose(scenario, '6,7,8');
                            }
                            if (value === 2) {
                                this.scenarioRepository.choose(scenario, '5,7,8');
                            }
                        } else {
                            // reset
                            this.scenarioRepository.choose(scenario, null);
                            [5,6,7,8].forEach((id) => this.scenarioRepository.setHidden(id));
                        }

                        this.setChoice(scenario, value);
                    }
                });
            
            case 'finalNegotiation':
                return new PromptConfig(scenario, {
                    options: 2,
                    callback: (value) => {
                        if (value) {
                            if (value === 1) {
                                this.scenarioRepository.choose(scenario, 59);
                            }
                            if (value === 2) {
                                this.scenarioRepository.choose(scenario, 58);
                            }
                        } else {
                            // reset
                            this.scenarioRepository.choose(scenario, null);
                            [58, 59].forEach((id) => this.scenarioRepository.setHidden(id));
                        }
                        this.setChoice(scenario, value);
                    }
                });

            case 'acceptTheAscension':
                return new PromptConfig(scenario, {
                    options: 2,
                    callback: (value) => {
                        if (value) {
                            if (value === 1) {
                                this.scenarioRepository.choose(scenario, null);
                            }
                            if (value === 2) {
                                this.scenarioRepository.choose(scenario, 77);
                            }
                        } else {
                            // reset
                            this.scenarioRepository.choose(scenario, null);
                            [77].forEach((id) => this.scenarioRepository.setHidden(id));
                        }
                        this.setChoice(scenario, value);
                    }
                });
            
            case 'mindtheifsWill':
            case 'embellismentsCompleted':
                return new PromptConfig(scenario, {
                    options: 3,
                    callback: (value) => {
                        this.setChoice(scenario, value);
                    }
                });
            
            case 'cratesLooted':
                return new PromptConfig(scenario, {
                    options: 4,
                    callback: (value) => {
                        this.setChoice(scenario, value);
                    }
                });
            
            case 'episodesOvercome':
            case 'wagonsEscaped':
                return new PromptConfig(scenario, {
                    options: 5,
                    callback: (value) => {
                        this.setChoice(scenario, value);
                    }
                });
            
            case 'startingMorale':
                return new PromptConfig(scenario, {
                    options: 6,
                    callback: (value) => {
                        this.setChoice(scenario, value);
                    }
                });
            
            case 'pylonsDestroyed':
                return new PromptConfig(scenario, {
                    options: 7,
                    callback: (value) => {
                        this.setChoice(scenario, value);
                    }
                });
            
            case 'burningMountain':
            case 'searchPiecesOfAnArtifact':
            case 'escapeFromTheHusk':
            case 'directingBeams':
            case 'undeadTerrors':
            case 'unseenPlight':
            case 'friendOfTheFishKing':
            case 'brothersSurvival':
            case 'rattuscasShare':
            case 'peaceNegotiations':
            case 'hungryMawDead':
            case 'sunAgatesReturned':
            default:
                return new PromptConfig(scenario, {
                    options: 2,
                    callback: (value) => {
                        this.setChoice(scenario, value);
                    }
                });
        }
    }

    setChoice(scenario, value, setComplete = true) {
        this.findScenariosWithChoice(scenario.prompt).each((s) => {
            s.promptChoice = value;
        });

        if (value !== null && setComplete) {
            this.scenarioRepository.changeState(scenario, ScenarioState.complete);
        }
    }

    isChoiceSet(id) {
        return this.findScenariosWithChoice(id).contains((s) => {
            return s.promptChoice
        });
    }

    findScenariosWithChoice(id) {
        return this.scenarioRepository.where((s) => {
            return s.prompt === id;
        });
    }

    get scenarioRepository() {
        return this._scenarioRepository || (this._scenarioRepository = new ScenarioRepository);
    }

    get achievementRepository() {
        return this._achievementRepository || (this._achievementRepository = new AchievementRepository);
    }
}

export default ChoiceService;
