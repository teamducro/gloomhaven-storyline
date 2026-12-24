<template>
    <span>
        <template class="w-full requirements-list" v-for="(condition, conditionIndex) in conditionsFiltered" :key="conditionIndex">
            <div class="w-full" v-for="(requirement, requirementIndex) in condition.requirements" :key="requirementIndex">
                <span class="flex items-center">
                    <i v-if="(conditionsFiltered.length > 1 || condition.requirements.length > 1) && requirementNotMet(requirement)"
                       class="material-icons outlined text-incomplete text-lg mr-1">error</i>
                    <template v-if="requirement.achievement">
                        {{ $t(requirement.achievement.name) }} ({{ $t(requirement.achievement.type) }})
                        {{ $t(requirement.state).toUpperCase() }}
                    </template>
                    <template v-if="requirement.scenario">
                        <scenario-number :scenario="requirement.scenario" show-name />
                        <span>&nbsp;{{ $t(requirement.state).toUpperCase() }}&nbsp;</span>
                    </template>
                    <template v-if="requirementIndex + 1 < condition.requirements.length">
                        {{ $t('and') }}
                    </template>
                    <template v-if="conditionIndex + 1 < conditionsFiltered.length">
                        {{ $t('or') }}
                    </template>
                </span>
            </div>
        </template>
    </span>
</template>

<script>

import AchievementRepository from "../../../repositories/AchievementRepository";
import ScenarioRepository from "../../../repositories/ScenarioRepository";
import {ScenarioState} from "../../../models/ScenarioState";

export default {
    props: {
        conditions: {
            type: Object
        },
        scenarioState: {
            type: String
        }
    },
    data() {
        return {
            achievementRepository: new AchievementRepository(),
            scenarioRepository: new ScenarioRepository(),
        };
    },
    computed: {
        conditionsFiltered() {
            return this.conditions.filter((condition) => {
                if (!condition.hidden_when && !condition.hidden) {
                    return true;
                }

                if (condition.hidden) {
                    return false;
                }

                return !this.achievementRepository
                    .findMany(condition.hidden_when)
                    .contains((achievement) => achievement.awarded);
            }).map((condition) => ({
                ...condition,
                requirements: this.requiredAchievements(condition)
            })).all();
        }
    },
    methods: {
        requiredAchievements(condition) {
            return [['complete', ScenarioState.complete], ['incomplete', ScenarioState.incomplete]]
                .flatMap(([key, state]) => (condition[key] || []).map((scenarioOrAchievementId) => (
                    Number.isInteger(scenarioOrAchievementId)
                        ? {scenario: this.scenarioRepository.find(scenarioOrAchievementId), state}
                        : {achievement: this.achievementRepository.find(scenarioOrAchievementId), state}
                )));
        },
        requirementNotMet(requirement) {
            if (this.scenarioState === ScenarioState.complete) {
                return false;
            }

            // Check achievements
            if (requirement.achievement) {
                if (requirement.state === ScenarioState.complete && !requirement.achievement.awarded ||
                    (requirement.state === ScenarioState.incomplete && requirement.achievement.awarded)) {
                    return true;
                }
            }

            // Check scenarios
            if (requirement.scenario) {
                if (requirement.state === ScenarioState.complete && requirement.scenario.isIncomplete() ||
                    (requirement.state === ScenarioState.incomplete && requirement.scenario.isComplete())) {
                    return true;
                }
            }

            return false;
        }
    }
}
</script>
