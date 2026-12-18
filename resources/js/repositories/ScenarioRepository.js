import AchievementRepository from "./AchievementRepository";
import Scenario from "../models/Scenario";
import ScenarioValidator from "../validators/ScenarioValidator";
import {ScenarioState} from "../models/ScenarioState";
import ItemTextParser from "../services/ItemTextParser";
import GameData from "../services/GameData";
import ScenarioCompletedService from "../services/ScenarioCompletedService";
import SheetRepository from "./SheetRepository";
import ItemRepository from "./ItemRepository";
import OverlayRepository from "./OverlayRepository";
import {Requirement} from "../models/Requirement";
import idIndex from "../services/idIndex";

export default class ScenarioRepository {
    fetch(game) {
        return collect(this.gameData.scenarios(game)).map((scenario) => {
            scenario = new Scenario(scenario);
            this.fetchChapter(scenario);
            this.fetchRegions(scenario);

            return scenario;
        });
    }

    changeState(scenario, state, shouldValidate = true) {
        if (!isNaN(scenario)) {
            scenario = this.find(scenario);
        }

        if (!scenario) {
            return;
        }

        const previousState = scenario.state;
        scenario.state = state;

        if (scenario.isComplete()) {
            this.processAchievements(scenario);
            this.processRewardedItems(scenario);
            this.scenarioCompletedService.complete(scenario);
        } else if (previousState === ScenarioState.complete && (scenario.isIncomplete() || scenario.isHidden())) {
            this.undoAchievements(scenario);
            this.scenarioCompletedService.rollback(scenario);
            this.processRewardedItems(scenario, false);
        }

        if (scenario.is_side && !scenario.required_by.isEmpty()) {
            if (!scenario.isHidden()) {
                this.processManualAchievements(scenario);
            } else {
                this.undoManualAchievements(scenario);
            }
        }

        if (shouldValidate) {
            this.scenarioValidator.validate();
        }
    }

    setHidden(scenario, shouldValidate = false) {
        this.changeState(scenario, ScenarioState.hidden, shouldValidate);
    }

    setIncomplete(scenario, shouldValidate = false) {
        this.changeState(scenario, ScenarioState.incomplete, shouldValidate);
    }

    setComplete(scenario, shouldValidate = false) {
        this.changeState(scenario, ScenarioState.complete, shouldValidate);
    }

    setBlocked(scenario, shouldValidate = false) {
        this.changeState(scenario, ScenarioState.blocked, shouldValidate);
    }

    setRequired(scenario, shouldValidate = false) {
        this.changeState(scenario, ScenarioState.required, shouldValidate);
    }

    choose(scenario, choice, validate = false) {
        if (choice) {
            scenario.state = ScenarioState.complete;
            scenario.choice = typeof choice === 'object' ? choice.id : choice;
        } else {
            scenario.choice = null;
        }

        if (validate) {
            this.scenarioValidator.validate();
        }
    }

    unlockTreasure(scenario, id, checked = true) {
        id = this.parseInt(id);
        scenario.unlockTreasure(id, checked);

        this.processTreasureItems(scenario, id, checked);

        let reloadScenarios = scenario.treasures_to.has(id)
            || scenario.achievements_from_treasures.has(id);

        // Only a treasure that grants an achievement can meet a completion rule (FC 107's treasure 90)
        if (this.processAchievementsFromTreasures(scenario, id, checked)) {
            this.scenarioCompletedService.complete(scenario, checked);
        }

        if (reloadScenarios) {
            this.scenarioValidator.validate();
        }

        return reloadScenarios;
    }

    prevScenarios(scenario) {
        return this.findMany(scenario.linked_from)
            .where('state', ScenarioState.complete)
            .merge(this.unlockedFromTreasureScenarios(scenario).items)
            .filter();
    }

    nextScenarios(scenario) {
        if (scenario.isComplete()) {
            return this.findMany(scenario.links_to)
                .where('state', '!=', ScenarioState.hidden)
                .merge(this.unlockedByTreasureScenarios(scenario).items)
                .filter();
        }

        return collect();
    }

    unlockedFromTreasureScenarios(scenario) {
        if (scenario.treasures_from.count()) {
            return this.findMany(scenario.treasures_from)
                .filter((treasureScenario) => {
                    const treasure = this.parseInt(treasureScenario.treasures_to.filter((treasure) => {
                        return treasure.includes(scenario.id);
                    }).keys().first());

                    return treasure && treasureScenario.isTreasureUnlocked(treasure);
                });
        }

        return collect();
    }

    unlockedByTreasureScenarios(scenario) {
        if (scenario.treasures_to.count()) {
            let unlocked = scenario.treasures_to.only(scenario.unlockedTreasures).flatten();
            return this.findMany(unlocked.items);
        }

        return collect();
    }

    isScenarioUnlockedByTreasure(scenario) {
        // Keep a completed scenario when its treasure is unchecked or was never checked.
        return (scenario.treasures_from.isNotEmpty() && scenario.isComplete())
            || this.unlockedFromTreasureScenarios(scenario).count() > 0;
    }

    processAchievements(scenario) {
        if (scenario.achievements_awarded) {
            scenario.achievements_awarded.each(achievement => {
                this.achievementRepository.gain(achievement);
            })
        }
        if (scenario.achievements_lost) {
            scenario.achievements_lost.each(achievement => {
                this.achievementRepository.lose(achievement);
            })
        }
        this.overlayRepository.findLinkedFrom(scenario).each(overlay => {
            this.overlayRepository.add(overlay.id);
        });
    }

    undoAchievements(scenario) {
        if (scenario.achievements_lost) {
            scenario.achievements_lost.each(id => {
                this.achievementRepository.gain(id);
            })
        }
        if (scenario.achievements_awarded) {
            scenario.achievements_awarded.each(id => {
                if (this.awardedFrom(id).isEmpty() || this.achievementRepository.find(id).upgrades.length) {
                    this.achievementRepository.remove(id);
                }
            })
        }
        this.overlayRepository.findLinkedFrom(scenario).each(overlay => {
            this.overlayRepository.remove(overlay.id);
        });
    }

    processRewardedItems(scenario, checked = true) {
        const items = scenario.rewardItems();

        // We can't automatically remove items, they may be obtained by other means,
        // Items may be unchecked in the item database.
        if (!checked) {
            return;
        }

        this.processItems(items, checked);
    }

    processTreasureItems(scenario, id, checked = true) {
        if (!scenario.treasures.includes(id)) {
            return;
        }

        // We can't automatically remove items, they may be obtained by other means,
        // Items may be unchecked in the item database.
        if (!checked) {
            return;
        }

        // The English text, so looting unlocks the same items in every language
        const treasureText = i18n.getLocaleMessage('en').treasures?.[`${scenario.game}-${id}`]?.name || '';
        let items = (new ItemTextParser).ids(treasureText);
        this.processItems(items, checked);
    }

    processItems(items, checked) {
        // Game-prefixed ids ("gh-34") are items of another game, not designs of the current game.
        items = items.filter(item => !isNaN(item) || !/^[a-z]+-/.test(item));

        if (!items.isEmpty()) {
            let sheet = this.sheetRepository.make(app.game);
            items.each(id => {
                // Store under the data id; skip parser false positives that match no item.
                const item = this.itemRepository.find(id);
                if (item) {
                    sheet.itemDesigns[item._id] = checked;
                }
            });
            sheet.store();
        }
    }

    processAchievementsFromTreasures(scenario, id, checked) {
        if (scenario.achievements_from_treasures.has(id)) {
            scenario.achievements_from_treasures.get(id).forEach((achievement) => {
                if (checked) {
                    this.achievementRepository.gain(achievement);
                } else {
                    this.achievementRepository.remove(achievement);
                }
            })

            return true;
        }

        return false;
    }

    processManualAchievements(scenario) {
        this.achievementRepository.getManualAchievementsByRequiredScenario(scenario, false)
            .each(achievement => {
                this.achievementRepository.gain(achievement.id);
            });
    }

    undoManualAchievements(scenario) {
        this.achievementRepository.getManualAchievementsByRequiredScenario(scenario, true)
            .each(achievement => {
                this.achievementRepository.remove(achievement.id);
            });
    }

    choice(scenario) {
        return this.findMany(scenario.choices).firstWhere('state', '!=', ScenarioState.hidden);
    }

    find(id) {
        return idIndex(this.get().items).get(this.parseInt(id));
    }

    findMany(list) {
        return collect().wrap(list).map((id) => {
            return this.find(id);
        }).filter();
    }

    findSolo(characterId) {
        return this.whereKeyValue("solo", characterId).first();
    }

    where(filter) {
        return this.get().filter(filter);
    }

    whereKeyValue(key, value) {
        return this.get().where(key, value);
    }

    get() {
        return app.scenarios || collect();
    }

    whereState(state) {
        return this.whereKeyValue("state", state);
    }

    awardedFrom(achievement) {
        if (typeof achievement === 'string') {
            achievement = this.achievementRepository.find(achievement);
        }

        let baseAchievement = this.achievementRepository
            .where((a) => {
                return a.upgrades.includes(achievement.id);
            })
            .first();
        if (baseAchievement) {
            achievement = baseAchievement;
        }

        return this.where((scenario, key) => {
            return (scenario.achievements_awarded && scenario.achievements_awarded.contains(achievement.id))
                || scenario.achievements_from_treasures.only(scenario.unlockedTreasures).flatten().items.includes(achievement.id);
        })
            .where('state', ScenarioState.complete);
    }

    requiredBy(achievement, types = ['complete', 'incomplete']) {
        if (typeof achievement === 'string') {
            achievement = this.achievementRepository.find(achievement);
        }

        return this.where((scenario, key) => {
            if (scenario.required_by.isEmpty()) {
                return false;
            }

            return scenario.required_by.contains((condition) => {
                return types.some((type) => (condition[type] || []).includes(achievement.id));
            });
        })
            .where('state', '!=', ScenarioState.hidden);
    }

    getSideScenarioByManualAchievement(achievement) {
        if (!achievement.unlocks_side_scenario) {
            return undefined;
        }

        return this.where((scenario) => {
            return scenario.is_side
                && !scenario.required_by.isEmpty()
                && scenario.required_by.contains((condition) => {
                    let complete = condition.complete || [];
                    return complete.includes(achievement.id);
                })
        }).first();
    }

    fetchChapter(scenario) {
        if (scenario.chapter_id) {
            const chapter = this.fetchAllChapters(scenario.game).firstWhere('id', scenario.chapter_id);
            if (chapter) {
                scenario.chapter_name = chapter.name;
            }
        }
    }

    fetchRegions(scenario) {
        if (scenario.region_ids.length) {
            scenario.regions = this.fetchAllRegions(scenario.game).whereIn('id', scenario.region_ids);
        }
    }

    setQuests(scenarios, quests) {
        scenarios.each(scenario => {
            scenario.quests = quests.whereIn('id', scenario.quests);
        });
    }

    fetchAllChapters(game) {
        return collect(this.gameData.chapters(game));
    }

    fetchAllRegions(game) {
        return collect(this.gameData.regions(game));
    }

    fetchRegionsWithScenarios(game) {
        const regionIds = this.where((scenario) => {
            return scenario.isVisible();
        }).pluck('region_ids').flatten().items;

        return this.fetchAllRegions(game).whereIn('id', regionIds);
    }

    parseInt(id) {
        return !isNaN(id) ? parseInt(id) : id;
    }

    get scenarioValidator() {
        return this._scenarioValidator || (this._scenarioValidator = new ScenarioValidator);
    }

    get achievementRepository() {
        return this._achievementRepository || (this._achievementRepository = new AchievementRepository());
    }

    get itemRepository() {
        return this._itemRepository || (this._itemRepository = new ItemRepository());
    }

    get sheetRepository() {
        return this._sheetRepository || (this._sheetRepository = new SheetRepository());
    }
    
    get overlayRepository() {
        return this._overlayRepository || (this._overlayRepository = new OverlayRepository());
    }

    get scenarioCompletedService() {
        return this._scenarioCompletedService || (this._scenarioCompletedService = new ScenarioCompletedService());
    }

    get gameData() {
        return this._gameData || (this._gameData = new GameData());
    }
}
