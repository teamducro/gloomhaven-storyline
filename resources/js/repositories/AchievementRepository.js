import Achievement from "../models/Achievement";
import ScenarioRepository from "./ScenarioRepository";
import AchievementGroup from "../models/AchievementGroup";
import {ScenarioState} from "../models/ScenarioState";
import GameData from "../services/GameData";
import ScenarioCompletedService from "../services/ScenarioCompletedService";
import Helpers from "../services/Helpers";
import SheetRepository from "./SheetRepository";
import idIndex from "../services/idIndex";
import {Requirement} from "../models/Requirement";

export default class AchievementRepository {

    fetch(game) {
        return collect(this.gameData.achievements(game)).map((achievement) => {
            achievement = new Achievement(achievement);
            return achievement;
        });
    }

    gain(id) {
        let achievement = this.find(id);

        if (!achievement) {
            return;
        }

        const wasAwarded = achievement.awarded;

        // An achievement can require an other achievement
        if (achievement.requirement) {
            let fulfilledRequirements = app.achievements
                .where('id', achievement.requirement)
                .where('awarded', true);
            if (fulfilledRequirements.count() === 0) {
                return;
            }
        }

        // Lose the current achievement in the group because it is replaced
        if (achievement.group) {
            let group = new AchievementGroup(achievement.group);
            if (group.current) {
                this.find(group.current).lose();
            }
            group.gain(achievement.id);
        }

        // Gain the next achievement from the upgrade list
        if (achievement.upgrades.length && achievement.awarded) {
            let next = this.findMany(achievement.upgrades)
                .first(item => !item.awarded);
            if (next) {
                next.gain();
            }
        }

        achievement.gain();
        this.unlockScenariosByAchievement(achievement);

        // "The Power of Enhancement" unlocks enhancements in Gloomhaven: turn them on once it's first
        // awarded. The user can still turn them off (or on without it) on the Abilities page.
        if (!wasAwarded && new GameData().campaignRule(app.game, 'enhancementAchievements').includes(achievement.id)) {
            const sheet = new SheetRepository().make(app.game);
            if (!sheet.enhancementsEnabled) {
                sheet.enhancementsEnabled = true;
                sheet.store();
            }
        }
    }

    // These achievements are unlocked via the user interface and may unlock scenarios.
    unlockScenariosByAchievement(achievement, unlock = true) {
        if (achievement.is_manual) {
            const scenario = this.scenarioRepository.getSideScenarioByManualAchievement(achievement)
            if (unlock && scenario
                && scenario.state !== ScenarioState.incomplete
                && scenario.state !== ScenarioState.complete) {
                this.scenarioRepository.changeState(scenario, ScenarioState.incomplete);
            } else if (!unlock && scenario && scenario.isVisible()) {
                this.scenarioRepository.changeState(scenario, ScenarioState.hidden);
            } else {
                // Also unlocks main scenarios that require the achievement, e.g. FH 101 by Into the Forest. Syncs as well.
                this.scenarioRepository.scenarioValidator.validate();
            }
        }
    }

    lockScenariosByAchievement(achievement) {
        this.unlockScenariosByAchievement(achievement, false);
    }

    remove(id) {
        let achievement = this.find(id);

        if (!achievement) {
            return;
        }

        // Gain the last achievement from the group because the current is lost.
        if (achievement.group) {
            let group = new AchievementGroup(achievement.group);
            group.remove(achievement.id);

            if (group.current) {
                this.find(group.current).gain();
            }
        }

        // Remove one achievement from the list
        if (achievement.upgrades.length) {
            let last = this.findMany(achievement.upgrades)
                .last(item => item.awarded) || achievement;
            last.remove();
        }

        achievement.remove();
        this.lockScenariosByAchievement(achievement);
    }

    lose(id) {
        const achievement = this.find(id);
        achievement?.lose();
    }

    find(id) {
        const achievement = idIndex(app.achievements.items).get(id);

        if (!achievement) {
            let message = 'Something went wrong, please refresh and try again.';
            app.$bus.$emit('toast', message, false);
        }

        return achievement;
    }

    findMany(list) {
        return collect().wrap(list).map((id) => {
            return this.find(id);
        }).filter();
    }

    where(filter) {
        return app.achievements.filter(filter);
    }

    searchManual(query) {
        query = Helpers.sanitize(query);
        const sheet = new SheetRepository().make(app.game);
        return this.where((achievement) => {
            return achievement.is_manual
                // Stacking stickers (Ancient Technology) can come from several events, so stay addable until full.
                && (achievement.upgrades.length ? achievement.count <= achievement.upgrades.length : !achievement.manual_awarded)
                && (!achievement.requires_event || sheet.hasEvent(achievement.requires_event))
                && Helpers.sanitize(achievement._name).startsWith(query);
        });
    }

    getSideScenariosWithManualAchievements() {
        let achievements = collect();

        this.scenarioRepository.where(scenario => {
            return scenario.is_side
                && scenario.isVisible()
                && !scenario.required_by.isEmpty();
        }).each(scenario => {
            this.getManualAchievementsByRequiredScenario(scenario, false)
                .each(achievement => achievements.push(achievement));
        });

        return achievements;
    }

    getManualAchievementsByRequiredScenario(scenario, isAwarded = true) {
        let achievements = collect();

        scenario.required_by.each((condition) => {
            // Conditions also hold scenario ids and tokens (rope, boat), which aren't achievements
            const complete = (condition.complete || []).filter(id => typeof id === 'string' && !Requirement.check(id));
            this.findMany(complete)
                .filter(achievement => achievement.is_manual && achievement.unlocks_side_scenario && achievement.manual_awarded === isAwarded)
                .each(achievement => achievements.push(achievement));
        });

        return achievements;
    }

    groups() {
        return app.achievements.filter((a) => a.group).pluck('group').unique()
            .map((group) => new AchievementGroup(group));
    }

    get scenarioRepository() {
        return this._scenarioRepository || (this._scenarioRepository = new ScenarioRepository());
    }

    get gameData() {
        return this._gameData || (this._gameData = new GameData());
    }

}
