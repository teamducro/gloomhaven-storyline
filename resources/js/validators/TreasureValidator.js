import ScenarioRepository from "../repositories/ScenarioRepository";

export default class TreasureValidator {
    scenarioRepository = new ScenarioRepository();

    validate() {
        app.scenarios.each((scenario) => {
            this.checkUnlockedItem(scenario);
        });
    }

    checkUnlockedItem(scenario) {
        scenario.treasures
            .filter(id => scenario.isTreasureUnlocked(id))
            .forEach(id => this.scenarioRepository.processTreasureItems(scenario, id));
    }
}
