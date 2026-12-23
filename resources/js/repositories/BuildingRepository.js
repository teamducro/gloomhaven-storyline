import Building from "../models/Building";
import {BuildingState} from "../models/BuildingState";
import GameData from "../services/GameData";

export default class BuildingRepository {
    gameData = new GameData();

    fetch(game) {
        return collect(this.gameData.buildings(game)).map((building) => {
            // Set starting buildings
            if (building.unlocked) {
                building.state = BuildingState.available;
            }
            if (building.built) {
                building.state = BuildingState.built;
                building.level = 1;
            }
            return new Building(building);
        });
    }

    changeState(building, state) {
        if (!isNaN(building)) {
            building = this.find(building);
        }

        if (!building) {
            return;
        }

        building.state = state;
    }

    setLocked(building) {
        this.changeState(building, BuildingState.locked);
    }

    setAvailable(building) {
        this.changeState(building, BuildingState.available);
    }

    setBuilt(building) {
        this.changeState(building, BuildingState.built);
    }

    setWrecked(building) {
        this.changeState(building, BuildingState.wrecked);
    }

    find(id) {
        return this.get().firstWhere('id', parseInt(id));
    }

    findName(name) {
        return this.get().firstWhere('_name', name);
    }

    where(filter) {
        return this.get().filter(filter);
    }

    get() {
        return app.buildings || collect();
    }

    whereState(state) {
        return this.get().where("state", state);
    }
}
