import store from "store/dist/store.modern";
import ApiRepository from "./ApiRepository";
import Story from "../apiModels/Story";
import reloadForNewBuild from "../services/app/reloadForNewBuild";

// Ids of stories with a local edit the server doesn't have yet; a remote update mustn't overwrite those.
export const unsynced = new Set();
const retries = new Map();
let retryDelay = 2000;

export default class StoryRepository extends ApiRepository {
    async stories(token = null) {
        const response = await this.api.withToken(token).get('stories');
        const storyResponses = collect(response.data.data);
        let promises = [];

        storyResponses.each(async (response) => {
            // Before any push, so a rejoin after a reset survives a failed push (the local copy still holds the revoked token).
            // A read-only link goes after it: the push of newer local edits needs the old, writable access.
            const afterPush = token && response.read_only === true;
            if (token && !afterPush) {
                this.storeAccess(response, token);
            }
            promises.push(this.updateStoryIfNeeded(response, token).finally(() => {
                if (afterPush) {
                    this.storeAccess(response, token);
                }
            }));
        });

        await Promise.all(promises);

        return this.getStories();
    }

    async create() {
        window.app.$bus.$emit('toast', 'Creating campaign...');

        return await this.api.post('stories')
            .then(response => {
                window.app.$bus.$emit('toast', 'Campaign created!');

                let storyResponse = response.data;
                this.storeStory(storyResponse);

                return new Story(storyResponse);
            })
            .catch(e => {
                window.app.$bus.$emit('toast', 'Failed to create campaign, try again later.', false);
            });
    }

    async update(story) {
        // Don't update the story if it's shared in read-only mode
        if (story.read_only) {
            return story;
        }

        const data = story.postData();

        window.app.$bus.$emit('toast', 'Saving progress...');

        return await this.api.withToken(story.token)
            .put('stories/' + story.id, data)
            .then(response => {
                window.app.$bus.$emit('toast', 'Progress saved!');
                unsynced.delete(story.id);
                clearTimeout(retries.get(story.id));
                retryDelay = 2000;

                let storyResponse = response.data;
                if (story.token) {
                    storyResponse.token = story.token;
                }
                this.storeStory(storyResponse);
                this.forgetDeleted(story);

                // Toast has a single slot, so report all conflicts at once. Escape: Toast renders the message as HTML.
                const conflicts = [...new Set((storyResponse.conflicted_keys || []).map(key => _.escape(this.describeConflictedKey(key))))];
                if (conflicts.length) {
                    window.app.$bus.$emit('toast', window.app.$t('sync-conflict', {resources: conflicts.join(', ')}), false);
                }

                return new Story(storyResponse);
            })
            .catch(e => {
                if (this.isDeleted(e)) {
                    this.removeDeleted(story);
                    return;
                }

                if (this.isRevoked(e, story)) {
                    this.notifyRevoked(story);
                    return;
                }

                // The API refuses writes from outdated builds; the local progress stays and is sent by the new build.
                if (e.response?.status === 426) {
                    unsynced.add(story.id);
                    if (!reloadForNewBuild()) {
                        window.app.$bus.$emit('toast', window.app.$t('update-required'), false);
                    }
                    return;
                }

                if (this.isTransient(e)) {
                    // Also when an earlier save of this story succeeded meanwhile.
                    unsynced.add(story.id);
                    this.retry(story);
                } else {
                    unsynced.delete(story.id);
                }

                let message = 'Failed to save progress, try again later.';

                if (e.response && e.response.status === 403 && e.response.data.message.includes('expired')) {
                    message = _.escape(e.response.data.message) + ' <a class="link" href="/tracker/#/campaigns">Click here</a>';
                }

                window.app.$bus.$emit('toast', message, false);
            });
    }

    // The server has deleted what was sent as null: sending it again later would delete what another device made since.
    forgetDeleted(story) {
        const deleted = Object.keys(story.data || {}).filter(key => story.data[key] === null);
        const isDeleted = (value, key) => value === null && deleted.includes(key);
        const stored = store.get(story.campaignId);
        if (stored && deleted.length) {
            store.set(story.campaignId, _.omitBy(stored, isDeleted));
        }
        if (window.app.campaignId === story.campaignId) {
            window.app.campaignData = _.omitBy(window.app.campaignData, isDeleted);
        }
    }

    async sharedStories() {
        const stories = this.getSharedStories();
        let promises = [];

        stories.each(story => {
            promises.push(this.find(story))
        });

        await Promise.all(promises);
    }

    // Resolves null when the story was deleted on the server, it's then removed locally.
    async find(story, updateStoryIfNeeded = true) {
        let response;
        try {
            response = await this.api.withToken(story.token).get('stories/' + story.id);
        } catch (e) {
            if (this.isDeleted(e)) {
                this.removeDeleted(story);
                return null;
            }
            if (this.isRevoked(e, story)) {
                this.notifyRevoked(story);
                return story;
            }
            throw e;
        }

        if (updateStoryIfNeeded) {
            return await this.updateStoryIfNeeded(response.data, story.token);
        }

        return new Story(response.data);
    }

    async findWithoutUpdates(story) {
        return this.find(story, false);
    }

    // If local campaign is newer than remote campaign, update it
    async updateStoryIfNeeded(response, token = null) {
        let remoteStory = new Story(response);
        const localStory = this.getStory(remoteStory.id);

        if (localStory
            && localStory.data != null
            && localStory.read_only === false
            && localStory.updated_at.isAfter(remoteStory.updated_at)) {
            remoteStory = await this.update(localStory);
            if (!remoteStory) {
                return;
            }
        } else {
            this.storeStory(response, token);
        }
        this.storeCampaignData(remoteStory);

        return remoteStory;
    }

    // Keeps the local copy's data but takes over the token and mode the server granted.
    storeAccess(response, token) {
        store.set('stories', collect(store.get('stories', [])).map(story => story.id === response.id
            ? {...story, token, read_only: response.read_only ?? story.read_only}
            : story
        ).toArray());
    }

    // Replaces the local copy with the server's, without pushing a newer local copy first.
    async reload(story) {
        const response = await this.api.withToken(story.token).get('stories/' + story.id);
        const replaced = this.replaceStory(response.data);
        if (!replaced) {
            throw new Error(`Campaign ${story.id} was removed from this device.`);
        }

        return replaced;
    }

    // Returns null when the campaign was removed from this device meanwhile, so it isn't added back.
    replaceStory(story) {
        const oldStory = this.getStory(story.id);
        if (!oldStory) {
            return null;
        }
        story.token = oldStory.token;
        story.is_shared = oldStory.is_shared;
        this.storeStory(story, oldStory.token);
        const s = new Story(story);
        this.storeCampaignData(s);
        return s;
    }

    storeStory(story, token) {
        this.storeStories([story], token);
    }

    storeStories(data, token) {
        const stories = collect(data);
        if (token) {
            stories.each(story => story.token = token);
        }
        const ids = stories.pluck('id').toArray();
        const otherStories = collect(store.get('stories', []))
            .filter(story => !ids.includes(story.id))
            .toArray();
        const storiesToStore = stories.merge(otherStories);
        store.set('stories', storiesToStore);
    }

    // Permanently deletes the campaign for all devices (patrons only), then removes it locally.
    async destroy(story) {
        await this.api.delete('stories/' + story.id);
        this.remove(story);
    }

    // Only a missing story counts (route model binding on stories/{story}), a 404 from a misrouted request or an outage page must not wipe local progress.
    // Rate limited, locked, server error or offline: worth sending again.
    isTransient(e) {
        const status = e.response?.status;
        return e.isAxiosError === true && (!status || [423, 429].includes(status) || status >= 500);
    }

    // Sends the latest local copy of the story again, waiting longer after each failure (2 s, doubling, max 60 s).
    retry(story) {
        clearTimeout(retries.get(story.id));
        retries.set(story.id, setTimeout(() => {
            retries.delete(story.id);
            const latest = this.getStory(story.id);
            if (latest) {
                this.update(latest);
            }
        }, retryDelay));
        retryDelay = Math.min(retryDelay * 2, 60000);
    }

    // The owner reset the link this player joined with.
    isRevoked(e, story) {
        return !!story.token && e.response?.status === 401;
    }

    // Local data stays; nothing is retried, the player needs the new link.
    notifyRevoked(story) {
        unsynced.delete(story.id);
        clearTimeout(retries.get(story.id));
        window.app.$bus.$emit('toast', window.app.$t('access-revoked'), false);
    }

    isDeleted(e) {
        return e.response?.status === 404 && /^No query results for model \[App\\Models\\Story\]/.test(e.response.data?.message);
    }

    // The campaign was deleted by its owner on another device. Its data may hold unsynced progress, so offer to keep it as the local campaign.
    async removeDeleted(story) {
        unsynced.delete(story.id);
        const data = store.get(story.campaignId);
        this.remove(story);
        const campaignId = window.app.campaignId === story.campaignId ? 'local' : window.app.campaignId;
        await window.app.switchCampaign(campaignId);
        // A shared campaign that was never played here is stored as {}, keeping it would wipe the local campaign.
        if (_.isEmpty(data)) {
            // Switching toasts as well, so toast afterwards to keep this message visible.
            window.app.$bus.$emit('toast', window.app.$t('campaign-deleted', {name: _.escape(story.name)}), false);
            return;
        }
        window.app.$bus.$emit('open-confirm', {
            title: story.name,
            message: window.app.$t('campaign-deleted', {name: story.name}),
            note: window.app.$t('campaign-deleted-keep'),
            callback: () => {
                store.set('local', data);
                if (window.app.campaignId === 'local') {
                    window.app.switchCampaign('local');
                }
            },
        });
    }

    remove(story) {
        const otherStories = collect(store.get('stories', []))
            .filter(s => s.id !== story.id)
            .toArray();
        store.set('stories', otherStories);
        store.remove(story.campaignId);
    }

    storeCampaignData(story) {
        store.set(story.campaignId, story.data);
    }

    // Maps a campaignData key to a human-readable label for the sync-conflict toast.
    describeConflictedKey(key) {
        if (key === 'sheet' || key.startsWith('sheet-')) {
            return window.app.$t('the Party Sheet');
        }
        if (key.startsWith('campaign-')) {
            return window.app.$t('the Campaign Sheet');
        }
        if (key.startsWith('diary-')) {
            return window.app.$t('diary.the-diary');
        }
        if (key.startsWith('character-')) {
            return window.app.campaignData[key]?.name || window.app.$t('a character');
        }
        if (key.startsWith('achievement-')) {
            const id = key.split('-').slice(1).join('-');
            return window.app.achievements?.firstWhere('id', id)?.name || window.app.$t('sync-achievement', {id});
        }
        for (const type of ['scenario', 'building', 'overlay']) {
            if (key.startsWith(type + '-')) {
                return window.app.$t('sync-' + type, {id: key.split('-').slice(2).join('-')});
            }
        }

        return window.app.$t('a resource');
    }

    getStories() {
        return collect(store.get('stories'))
            .map(story => new Story(story));
    }

    getStory(id) {
        return this.getStories().firstWhere('id', parseInt(id));
    }

    getSharedStories() {
        return this.getStories().filter((story) => story.is_shared);
    }
}
