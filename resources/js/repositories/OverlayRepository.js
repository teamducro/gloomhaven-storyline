import Overlay from "../models/Overlay";
import GameData from "../services/GameData";
import ScenarioValidator from "../validators/ScenarioValidator";

export default class OverlayRepository {
    gameData = new GameData();

    fetch(game) {
        return collect(this.gameData.overlays(game)).map((overlay) => {
            return new Overlay(overlay);
        });
    }

    add(id) {
        let overlay = this.find(id);

        if (!overlay) {
            return;
        }

        overlay.present = true;

        // potentially unlock scenarios
        this.scenarioValidator.validate();
    }

    remove(id) {
        let overlay = this.find(id);

        if (!overlay) {
            return;
        }

        overlay.present = false;

        // potentially lock scenarios
        this.scenarioValidator.validate();
    }

    findLinkedFrom(scenario) {
        return this.where(overlay => overlay.linkedFrom.contains(scenario.id));
    }

    find(id) {
        return this.get().firstWhere('id', id);
    }

    where(filter) {
        return this.get().filter(filter);
    }

    get() {
        return app.overlays || collect();
    }

    get scenarioValidator() {
        return this._scenarioValidator || (this._scenarioValidator = new ScenarioValidator);
    }
}
