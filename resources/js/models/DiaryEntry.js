import Storable from './Storable';
import Versionable from "./Versionable";

// One moment in the campaign diary: the changes one action caused, a custom note (text) or the baseline of an older campaign.
class DiaryEntry {

    constructor(data = {}) {
        this.id = data.id;
        this.version = data.version;
        this.hash = data.hash;
        this.game = data.game;
        this.date = data.date;
        this.created = data.created;
        this.updated = data.updated;
        this.changes = data.changes || [];
        this.text = data.text;
        this.note = data.note;
        this.baseline = data.baseline;
        // Split out of the baseline: deleting it puts its lines back there.
        this.split = data.split;

        this.fieldsToStore = {
            "version": "version",
            "hash": "hash",
            "game": "game",
            "date": "date",
            "created": "created",
            "updated": "updated",
            "changes": {"changes": []},
            "text": "text",
            "note": "note",
            "baseline": "baseline",
            "split": "split",
        };

        if (this.id) {
            this.read();
        }
    }

    key() {
        return 'diary-' + this.id;
    }
}

Object.assign(DiaryEntry.prototype, Storable);
Object.assign(DiaryEntry.prototype, {parentStore: Storable.store});
Object.assign(DiaryEntry.prototype, Versionable);

export default DiaryEntry;
