import ScenarioRepository from "../repositories/ScenarioRepository";
import AchievementRepository from "../repositories/AchievementRepository";
import {ScenarioState} from "../models/ScenarioState";
import QuestValidator from "../services/QuestValidator";
import ChoiceService from "../services/ChoiceService";
import AchievementValidator from "./AchievementValidator";
import StorySyncer from "../services/StorySyncer";
import SheetRepository from "../repositories/SheetRepository";
import {Requirement} from "../models/Requirement";
import OverlayRepository from "../repositories/OverlayRepository";

export default class ScenarioValidator {
    scenarioRepository = new ScenarioRepository();
    achievementRepository = new AchievementRepository();
    overlayRepository = new OverlayRepository();
    achievementValidator = new AchievementValidator();
    questValidator = new QuestValidator();
    choiceService = new ChoiceService();
    storySyncer = new StorySyncer();

    validate(shouldSync = true) {
        this.needsValidating = true;
        this.sheet = (new SheetRepository).make(app.game);
        this.partyCharacterIds = null;
        let count = 1;

        // Validate all scenarios
        while (this.needsValidating) {
            this.needsValidating = false;
            app.scenarios.each((scenario) => {
                // Linked scenarios' states don't change while this scenario is checked
                const linkedScenarios = this.linkedScenarios(scenario);
                const states = linkedScenarios.pluck('state', 'state');
                if (linkedScenarios.where('hasChoices', true).isEmpty()) {
                    this.checkHidden(scenario, states);
                } else {
                    this.checkChoice(scenario, linkedScenarios, states);
                }
                this.resetPrompts(scenario);
                this.checkRequired(scenario, states);
            });

            // Prevent infinite loop
            if (count > 4) {
                this.needsValidating = false;
            }
            count++;
        }

        // Validate all achievements
        this.achievementValidator.validate();

        // Validate all quest summaries
        this.questValidator.validate();

        // Sync story with server
        if (shouldSync) {
            this.storySyncer.store();
        }
    }

    checkHidden(scenario, states) {
        const unlocked = this.isUnlockedByStory(scenario, states);

        if (scenario.isHidden()) {
            if (unlocked) {
                if (scenario.hasManualRequirement()) {
                    this.scenarioRepository.setRequired(scenario);
                } else {
                    this.scenarioRepository.setIncomplete(scenario);
                }
                this.needsValidating = true;
            }
        } else if (!unlocked && !scenario.is_side) {
            this.scenarioRepository.setHidden(scenario);
            this.needsValidating = true;
        }
    }

    checkChoice(scenario, linkedScenarios, states) {
        const chosen = linkedScenarios.contains(s => String(s.choice).split(',').includes(String(scenario.id)));
        const available = this.scenarioRepository.isScenarioUnlockedByTreasure(scenario)
            || linkedScenarios.contains(s => !s.hasChoices && s.isComplete())
            || (chosen && states.has(ScenarioState.complete));

        if (scenario.isHidden() && available) {
            this.scenarioRepository.setIncomplete(scenario);
            this.needsValidating = true;
        } else if (!scenario.isHidden() && !available) {
            this.scenarioRepository.setHidden(scenario);
            this.needsValidating = true;
        }
    }

    resetPrompts(scenario) {
        if (scenario.hasChoices && scenario.choice && scenario.isIncomplete()) {
            scenario.choice = null;
        }

        if (scenario.hasPrompt && scenario.isIncomplete()) {
            let promptConfig = this.choiceService.getPromptConfig(scenario);
            if (typeof promptConfig.callback === 'function') {
                promptConfig.callback(null);
            }
        }
    }

    checkRequired(scenario, states) {
        // Skip when no linked scenarios are completed, scenario is hidden or was completed before
        if ((!scenario.is_side && states.has(ScenarioState.complete) === false) || scenario.isHidden() || scenario.isComplete()) {
            return;
        }

        let blockingConditions = scenario.blocks_on;
        let shouldBeBlocked = !!blockingConditions.count() && blockingConditions.contains((condition) => {
            let complete = condition.complete || [];
            let completeCheck = !!complete.length && this.checkCompleteConditions(complete);

            let incomplete = condition.incomplete || [];
            let incompleteCheck = !!incomplete.length && this.checkIncompleteConditions(incomplete);

            let lost = condition.lost || [];
            let lostCheck = lost.length && lost.every((achievementId) => {
                let achievement = this.achievementRepository.find(achievementId) || {};
                return achievement.lost;
            });

            return completeCheck || incompleteCheck || lostCheck;
        });

        if (shouldBeBlocked) {
            if (!scenario.isBlocked()) {
                this.scenarioRepository.setBlocked(scenario);
                this.needsValidating = true;
            }
            return;
        }

        // Skip requirement checks when scenario requirements are manually unlocked
        if (scenario.hasManualRequirement()) {
            // Reset blocked scenario if no longer blocked
            if (!shouldBeBlocked && scenario.isBlocked()) {
                this.scenarioRepository.setIncomplete(scenario);
            }
            return;
        }

        let requiringConditions = scenario.required_by;
        let shouldBeRequired = !!requiringConditions.count() && requiringConditions.contains((condition) => {
            let allIncompleteRequirementsOk = this.checkIncompleteConditions(condition.incomplete || []);
            let allCompleteRequirementsOk = this.checkCompleteConditions(condition.complete || []);

            return allIncompleteRequirementsOk && allCompleteRequirementsOk;
        }) === false;

        if (shouldBeRequired && !scenario.isRequired()) {
            this.scenarioRepository.setRequired(scenario);
            this.needsValidating = true;
        }

        if (!shouldBeBlocked && !shouldBeRequired && !scenario.isIncomplete()) {
            this.scenarioRepository.setIncomplete(scenario);
            this.needsValidating = true;
        }
    }

    checkCompleteConditions(conditions, shouldBeCompleted = true) {
        return conditions.every((scenarioOrAchievementId) => {
            // Scenarios
            if (Number.isInteger(scenarioOrAchievementId)) {
                let scenario = this.scenarioRepository.find(scenarioOrAchievementId) || {};
                return shouldBeCompleted ? scenario.isComplete() : !scenario.isComplete();
            }
            // Building / Overlay / Calendar Requirements
            else if (Requirement.check(scenarioOrAchievementId)) {
                const overlayId = Requirement.overlayId(scenarioOrAchievementId);
                const overlay = this.overlayRepository.find(overlayId);
                if (overlay) {
                    return shouldBeCompleted ? overlay.present : !overlay.present;
                }
                return shouldBeCompleted;
            }
            // Achievements
            else {
                let achievement = this.achievementRepository.find(scenarioOrAchievementId) || {};
                return shouldBeCompleted ? achievement.awarded : !achievement.awarded;
            }
        });
    }

    checkIncompleteConditions(conditions) {
        return this.checkCompleteConditions(conditions, false);
    }

    linkedScenarios(scenario) {
        return this.scenarioRepository.findMany(scenario.linked_from);
    }

    linkedStates(scenario) {
        return this.linkedScenarios(scenario).pluck('state', 'state');
    }

    // Unlocked without a manual unlock such as a personal quest
    isUnlockedByStory(scenario, states = this.linkedStates(scenario)) {
        return states.has(ScenarioState.complete)
            || this.scenarioRepository.isScenarioUnlockedByTreasure(scenario)
            || !!scenario.root
            || !!this.soloScenarioUnlocked(scenario);
    }

    soloScenarioUnlocked(scenario) {
        if (!scenario.solo) {
            return false;
        }

        this.partyCharacterIds ??= collect(this.sheet.characters).pluck('id').toArray();

        return this.sheet.characterUnlocks[scenario.solo] || this.partyCharacterIds.includes(scenario.solo)
    }
}
