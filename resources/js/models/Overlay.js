import Storable from './Storable';
import UsesTranslations from "./UsesTranslations";
import {BuildingWreckedCost} from "./BuildingWreckedCost";
import {BuildingUpgradeCost} from "./BuildingUpgradeCost";
import Versionable from "./Versionable";

class Overlay {

    constructor(data) {
        this.id = data.id;
        this.version = data.version;
        this.hash = data.hash;
        this._name = data.name;
        this._present = data.present || false;
        this.coordinates = data.coordinates || {};
        this.linkedFrom = collect(data.linked_from || []);
        this.icon = data.icon || null;
        this.upgradeCost = data.upgrade_cost || null;
        this.game = data.game;
        this.translationKey = `overlays.${this.game}-${this.id}`;

        this.fieldsToStore = {
            "version": "version",
            "hash": "hash",
            "name": "_name", // Because the name of the Boat is customisable
            "present": "_present",
        };

        this.read();
    }

    set name(name) {
        // Only allow the Boat to have its name changed
        if (this.game === 'fh' && this.id === 'A' && this._name !== name) {
            this._name = name;
            this.store();
        }
    }

    get name() {
        // Return the stored name for the Boat, and the translation for everything else
        if (this.game === 'fh' && this.id === 'A') {
            return this._name;
        }
        return this._name ? this.$tPrefix('name') : '';
    }

    set present(present) {
        if (this._present === present) {
            return;
        }
        this._present = present;
        this.store();
    }

    get present() {
        return this._present;
    }

    checkBuildCost(resources) {
        return this.checkResources(resources, this.upgradeCost, BuildingUpgradeCost);
    }

    checkResources(resources, cost, map) {
        if (!cost || !resources) {
            return true;
        }

        return Object.entries(map).every(
            ([name, index]) => resources[name] >= cost[index]
        );
    }

    image() {
        return '/img/overlays/' + this.game + '/' + this.id + '.png';
    }

    key() {
        return 'overlay-' + this.game + '-' + this.id;
    }
}

Object.assign(Overlay.prototype, Storable);
Object.assign(Overlay.prototype, {parentStore: Storable.store});
Object.assign(Overlay.prototype, UsesTranslations);
Object.assign(Overlay.prototype, Versionable);

export default Overlay;
