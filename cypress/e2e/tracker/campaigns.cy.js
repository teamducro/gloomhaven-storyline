import utilities from "../utilities";
import LZString from "lz-string";

describe('Campaigns', () => {

    it('It shows a validation message on an incorrect email', () => {
        cy.visit('/tracker/#/campaigns');
        cy.contains('Campaigns');

        utilities.startServer();
        cy.intercept('POST', '**/mail-login-link', {
            statusCode: 422,
            fixture: 'incorrect-email.json'
        }).as('mailLoginLink');

        utilities.scrollTo('50%');
        cy.get('#request-login-link').within(() => {
            cy.get('input[name=email]').type('test', {scrollBehavior: false});
            cy.get('form').submit();
            cy.wait('@mailLoginLink').should((interception) => {
                expect(interception.request.body.email).eq('test');
            });
            cy.contains('The email must be a valid email address.');
        });
    });

    it('It shows an error when requesting a login link fails without a response', () => {
        // Given
        utilities.startServer();
        cy.intercept('POST', '**/mail-login-link', {forceNetworkError: true}).as('mailLoginLink');
        cy.visit('/tracker/#/campaigns');

        // When
        cy.get('#request-login-link').within(() => {
            cy.get('input[name=email]').type('test@example.com');
            cy.get('form').submit();
        });

        // Then
        cy.wait('@mailLoginLink');
        cy.get('#request-login-link').contains('Failed to send the email, try again later.');
    });

    it('It submits the campaign code from the url', () => {
        utilities.startServer();
        cy.intercept('POST', '**/login/story-code', {
            statusCode: 422,
            fixture: 'incorrect-code.json'
        }).as('storyCode');

        cy.visit('/tracker/?code=654321abc#/campaigns');

        cy.wait('@storyCode').should((interception) => {
            expect(interception.request.body.code).eq('654321');
        });
    });

    it('It shows an error when the campaign code request fails without a response', () => {
        // Given
        utilities.startServer();
        cy.intercept('POST', '**/login/story-code', {forceNetworkError: true}).as('storyCode');

        // When
        cy.visit('/tracker/?code=654321#/campaigns');

        // Then
        cy.wait('@storyCode');
        cy.get('#join-shared-campaign').contains('Failed to load the campaign from the server, try again later.');
    });

    it('It shows an error when loading the shared campaign fails', () => {
        // Given
        utilities.startServer();
        cy.intercept('POST', '**/login/story-code', {body: {access_token: 'token'}}).as('storyCode');
        cy.intercept('GET', '**/stories', {forceNetworkError: true}).as('stories');

        // When
        cy.visit('/tracker/?code=654321#/campaigns');

        // Then
        cy.wait('@stories');
        cy.get('#join-shared-campaign').contains('Failed to load the campaign from the server, try again later.');
    });

    describe('Joining with a share link', () => {
        const joined = {id: 9, name: 'Joined', data: {}, games: ['gh'], expires_at: '2099-01-01', hash: 'x', is_shared: true};

        it('It joins the shared campaign from a share link', () => {
            // Given the server accepts the link
            utilities.startServer();
            cy.intercept('POST', '**/login/story-link', {body: {access_token: 'link-token'}}).as('storyLink');
            cy.intercept('GET', '**/stories', {body: {data: [joined]}}).as('stories');
            cy.intercept('GET', '**/stories/9', {body: joined});

            // When the player opens the link, with characters outside the token that are stripped
            cy.visit('/tracker/?join=AbC123xyz-%3Cb%3E#/campaigns');

            // Then the campaign is selected and the story page opens
            cy.wait('@storyLink').its('request.body.token').should('eq', 'AbC123xyzb');
            cy.wait('@stories').its('request.headers.authorization').should('eq', 'Bearer link-token');
            cy.location('hash').should('eq', '#/story');
            cy.window().then(win => {
                expect(win.app.campaignId).to.equal('_9');
                expect(JSON.parse(win.localStorage.getItem('stories'))[0].name).to.equal('Joined');
            });
        });

        it('It joins the shared campaign when the player leaves the page before it loads', () => {
            // Given the campaigns reply is held back until the player has left the page
            let release;
            utilities.startServer();
            cy.intercept('POST', '**/login/story-link', {body: {access_token: 'link-token'}}).as('storyLink');
            cy.intercept('GET', '**/stories', req => new Promise(resolve => release = resolve).then(() => req.reply({body: {data: [joined]}}))).as('stories');
            cy.intercept('GET', '**/stories/9', {body: joined});

            // When the player opens the link and goes to the party page before the campaigns arrive
            cy.visit('/tracker/?join=AbC123xyz#/campaigns');
            cy.wait('@storyLink');
            cy.window().then(win => win.location.hash = '#/party');
            cy.get('#join-shared-campaign').should('not.exist').then(() => release());

            // Then the campaign is still selected, without an uncaught error
            cy.wait('@stories');
            cy.window().its('app.campaignId').should('eq', '_9');
        });

        it('It keeps the new token when rejoining after a reset with a newer local copy', () => {
            // Given a local copy edited after the server's, still holding the revoked token
            const remote = {...joined, updated_at: '2026-01-01T00:00:00Z', read_only: false};
            utilities.startServer();
            cy.intercept('POST', '**/login/story-link', {body: {access_token: 'new-token'}});
            cy.intercept('GET', '**/user', {statusCode: 500});
            cy.intercept('GET', '**/stories', {body: {data: [remote]}});
            // The revoked token still opened at boot gets refused, only the new token is accepted
            cy.intercept('GET', '**/stories/9', req => req.reply(req.headers.authorization === 'Bearer new-token' ? {body: remote} : {statusCode: 401}));
            cy.intercept('PUT', '**/stories/9', {statusCode: 500}).as('push');
            cy.visit('/');
            cy.window().then(win => {
                win.localStorage.setItem('stories', JSON.stringify([
                    {...remote, token: 'old-token', is_shared: true, updated_at: '2026-06-01T00:00:00Z', data: {sheet: {notes: 'Local notes'}}}
                ]));
            });

            // When the player opens the new link and the push of the local copy fails
            cy.visit('/tracker/?join=NewLinkToken#/campaigns');

            // Then the push used the new token and it is kept for later saves
            cy.wait('@push').its('request.headers.authorization').should('eq', 'Bearer new-token');
            cy.window().then(win => {
                const stored = JSON.parse(win.localStorage.getItem('stories'));
                expect(stored[0].token).to.equal('new-token');
                expect(stored[0].data.sheet.notes).to.equal('Local notes');
            });
        });

        it('It shows the error of an expired share link', () => {
            // Given the campaign license of the link has expired
            utilities.startServer();
            cy.intercept('POST', '**/login/story-link', {
                statusCode: 422,
                body: {message: 'The given data was invalid.', errors: {token: ["This campaign's license has expired, ask the owner to renew."]}}
            }).as('storyLink');

            // When the player opens it
            cy.visit('/tracker/?join=expiredtoken#/campaigns');

            // Then the message is shown and the player stays on the campaigns page
            cy.wait('@storyLink');
            cy.get('#join-shared-campaign').contains("This campaign's license has expired, ask the owner to renew.");
            cy.location('hash').should('eq', '#/campaigns');
        });

        it('It shows the error of an invalid share link', () => {
            // Given the server does not know the link
            utilities.startServer();
            cy.intercept('POST', '**/login/story-link', {
                statusCode: 422,
                body: {message: 'The given data was invalid.', errors: {token: ['This link is invalid, ask the campaign owner for the current one.']}}
            }).as('storyLink');

            // When the player opens it
            cy.visit('/tracker/?join=unknowntoken#/campaigns');

            // Then the message is shown and the player stays on the campaigns page
            cy.wait('@storyLink');
            cy.get('#join-shared-campaign').contains('This link is invalid, ask the campaign owner for the current one.');
            cy.location('hash').should('eq', '#/campaigns');
        });

        it('It takes the campaign of the owner when a read-only player with a newer copy gets edit access', () => {
            // Given a read-only campaign with other progress transferred into it, whose link the owner has reset
            const remote = {...joined, updated_at: '2026-01-01T00:00:00Z', read_only: false, data: {sheet: {notes: 'Notes of the owner'}}};
            const transferred = {sheet: {notes: 'Transferred notes'}};
            utilities.startServer();
            cy.intercept('POST', '**/login/story-link', {body: {access_token: 'edit-token'}});
            cy.intercept('GET', '**/user', {statusCode: 500});
            cy.intercept('GET', '**/stories', {body: {data: [remote]}});
            cy.intercept('GET', '**/stories/9', req => req.reply(req.headers.authorization === 'Bearer edit-token' ? {body: remote} : {statusCode: 401}));
            const pushedNotes = [];
            cy.intercept('PUT', '**/stories/9', req => {
                const data = JSON.parse(req.body.data);
                pushedNotes.push(data.sheet.notes);
                req.reply({body: {...remote, updated_at: '2026-07-01T00:00:00Z', data}});
            });
            cy.visit('/');
            cy.window().then(win => {
                win.localStorage.setItem('stories', JSON.stringify([
                    {...remote, read_only: true, token: 'read-token', is_shared: true, updated_at: '2026-06-01T00:00:00Z', data: transferred}
                ]));
                win.localStorage.setItem('_9', JSON.stringify(transferred));
            });

            // When the player opens the edit link
            cy.visit('/tracker/?join=EditLink#/campaigns');

            // Then the campaign of the owner is opened for editing, and the transferred progress isn't sent
            cy.location('hash').should('eq', '#/story');
            cy.window().should(win => {
                const stored = JSON.parse(win.localStorage.getItem('stories'));
                expect(win.app.campaignData.sheet.notes).to.equal('Notes of the owner');
                expect(stored[0].token).to.equal('edit-token');
                expect(stored[0].read_only).to.equal(false);
                expect(pushedNotes).not.to.include('Transferred notes');
            });
        });

        it('It pushes newer local edits instead of overwriting them when joining with a read-only link', () => {
            // Given a local copy edited after the server's, with an edit token
            const remote = {...joined, updated_at: '2026-01-01T00:00:00Z', read_only: true};
            const progress = {sheet: {notes: 'Local notes'}};
            utilities.startServer();
            cy.intercept('POST', '**/login/story-link', {body: {access_token: 'read-token'}});
            cy.intercept('GET', '**/user', {statusCode: 500});
            cy.intercept('GET', '**/stories', {body: {data: [remote]}});
            cy.intercept('GET', '**/stories/9', req => req.reply(req.headers.authorization === 'Bearer old-token' ? {body: {...remote, read_only: false}} : {body: remote}));
            // The server echoes the pushed data back
            cy.intercept('PUT', '**/stories/9', req => req.reply({body: {...remote, read_only: false, updated_at: '2026-07-01T00:00:00Z', data: JSON.parse(req.body.data)}})).as('push');
            cy.visit('/');
            cy.window().then(win => {
                win.localStorage.setItem('stories', JSON.stringify([
                    {...remote, read_only: false, token: 'old-token', is_shared: true, updated_at: '2026-06-01T00:00:00Z', data: progress}
                ]));
                win.localStorage.setItem('_9', JSON.stringify(progress));
            });

            // When the player opens the read-only link
            cy.visit('/tracker/?join=ReadOnlyLink#/campaigns');

            // Then the edits are pushed with the old token and kept, and the campaign becomes read-only
            cy.wait('@push').its('request.headers.authorization').should('eq', 'Bearer old-token');
            cy.location('hash').should('eq', '#/story');
            cy.window().then(win => {
                const stored = JSON.parse(win.localStorage.getItem('stories'));
                expect(JSON.parse(win.localStorage.getItem('_9')).sheet.notes).to.equal('Local notes');
                expect(stored[0].token).to.equal('read-token');
                expect(stored[0].read_only).to.equal(true);
            });
        });

        it('It keeps a free game when the campaign includes only purchasable games', () => {
            // Given a Gloomhaven-only campaign
            utilities.startServer();
            cy.intercept('POST', '**/login/story-link', {body: {access_token: 'link-token'}});
            cy.intercept('GET', '**/stories', {body: {data: [joined]}});
            cy.intercept('GET', '**/stories/9', {body: joined});

            // When the player joins it from Jaws of the Lion
            cy.visit('/tracker/?join=AbC123xyz&game=jotl#/campaigns');

            // Then Jaws of the Lion stays selected
            cy.location('hash').should('eq', '#/story');
            cy.window().then(win => expect(win.app.game).to.equal('jotl'));
        });

        it('It selects the first game of the campaign when it does not include the current game', () => {
            // Given a Frosthaven-only campaign
            const fhOnly = {...joined, games: ['fh']};
            utilities.startServer();
            cy.intercept('POST', '**/login/story-link', {body: {access_token: 'link-token'}});
            cy.intercept('GET', '**/stories', {body: {data: [fhOnly]}});
            cy.intercept('GET', '**/stories/9', {body: fhOnly});

            // When the player joins it from Gloomhaven
            cy.visit('/tracker/?join=AbC123xyz&game=gh#/campaigns');

            // Then Frosthaven is selected
            cy.location('hash').should('eq', '#/story');
            cy.window().then(win => expect(win.app.game).to.equal('fh'));
        });
    });

    it('It can request a login email', () => {
        cy.visit('/tracker/#/campaigns');

        utilities.startServer();
        cy.intercept('POST', '**/mail-login-link', {
            fixture: 'request-login-email.json'
        }).as('mailLoginLink');

        utilities.scrollTo('50%');
        cy.get('#request-login-link').within(() => {
            cy.get('input[name=email]').type('test', {scrollBehavior: false});
            cy.get('form').submit();
            cy.contains('An email has been sent to your inbox.');
        });
        cy.get('@csrf.all').should('have.length', 1);
    });

    it('It redirects to the checkout url of the purchased games', () => {
        utilities.startServer();
        cy.intercept('POST', '**/checkout', {
            body: {session: 'cs_test', url: '/tracker/?payment_success#/campaigns'}
        }).as('checkout');
        cy.visit('/tracker/#/campaigns');

        cy.contains('#campaigns button.mdc-button--raised', 'Buy new shared campaign').click();
        cy.get('.mdc-dialog--open').contains('You are purchasing a new shared campaign license');
        cy.get('.mdc-dialog--open').within(() => {
            cy.contains('label', 'Frosthaven').click();
            cy.contains('Total: €4,99');
            cy.contains('label', 'Gloomhaven (1st & 2nd)').click();
            cy.get('.number-field-container button').contains('add').click();
            cy.contains('Total: €19,96');
            cy.contains('button', 'Purchase').click();
        });

        cy.wait('@checkout').its('request.body').should('deep.equal', {games: ['fh', 'gh'], years: 2});
        cy.contains('Payment Successful!');
    });

    it('It asks to renew an owned campaign or buy a new one', () => {
        utilities.startServer();
        cy.intercept('POST', '**/checkout/1', {
            body: {session: 'cs_test', url: '/tracker/?payment_success#/campaigns'}
        }).as('renew');
        cy.visit('/tracker/#/campaigns');
        cy.window().then((win) => {
            win.localStorage.setItem('stories', JSON.stringify([
                {id: 1, name: 'Owned', data: {}, games: ['gh'], expires_at: '2099-01-01'}
            ]));
        });
        cy.reload();

        cy.contains('#campaigns button.mdc-button--raised', 'Buy new shared campaign').click();
        cy.get('.mdc-dialog--open').within(() => {
            cy.contains('Renew an existing campaign or buy a new one?');
            cy.contains('Owned');
            cy.contains('button', 'Extend').click();
        });
        cy.get('.mdc-dialog--open').contains('You are renewing your existing shared campaign license');
        cy.get('.mdc-dialog--open button').contains('Cancel').click();

        cy.contains('#campaigns button.mdc-button--raised', 'Buy new shared campaign').click();
        cy.get('.mdc-dialog--open button').contains('Buy new campaign').click();
        cy.get('.mdc-dialog--open').contains('You are purchasing a new shared campaign license');
        cy.get('.mdc-dialog--open button').contains('Cancel').click();

        // A renewal keeps the games of the campaign
        cy.contains('#campaigns button.mdc-button--raised', 'Buy new shared campaign').click();
        cy.get('.mdc-dialog--open').contains('button', 'Extend').click();
        cy.get('.mdc-dialog--open').contains('button', 'Purchase').click();
        cy.wait('@renew').its('request.body').should('deep.equal', {games: ['gh'], years: 1});
    });

    const ownedStory = {id: 7, name: 'Doomed', data: {}, games: ['gh'], expires_at: '2099-01-01', hash: 'x'};

    function visitWithStories({isPatron, stories, page = 'campaigns', campaignId = 'local', blobs = {}}) {
        utilities.startServer();
        // The state comes from local storage, the sync requests fail like when offline
        cy.intercept('GET', '**/user', {statusCode: 500});
        cy.intercept('GET', '**/stories', {statusCode: 500});
        // Seed from the website page, a still running tracker from the previous test would overwrite the data
        cy.visit('/');
        cy.window().then((win) => {
            win.localStorage.setItem('token', JSON.stringify('secret'));
            win.localStorage.setItem('user', JSON.stringify({id: 1, name: 'Test', email: 'a@b.c', is_patron: isPatron}));
            win.localStorage.setItem('stories', JSON.stringify(stories));
            win.localStorage.setItem('campaignId', JSON.stringify(campaignId));
            Object.entries(blobs).forEach(([key, blob]) => win.localStorage.setItem(key, JSON.stringify(blob)));
        });
        cy.visit('/tracker/#/' + page);
    }

    it('It uses the own token again after a failed request with the token of a shared campaign', () => {
        // Given a player who is logged in
        cy.intercept('GET', '**/stories/9', {statusCode: 500}).as('shared');
        cy.intercept('GET', '**/stories/8', {statusCode: 500}).as('own');
        visitWithStories({isPatron: false, stories: []});
        cy.window().its('app.scenarios').should('exist');

        // When a request with a shared campaign's token fails, and another request follows
        cy.window().then(async ({app}) => {
            const api = app.storyRepository.api;
            await api.withToken('shared-token').get('/stories/9').catch(() => {});
            await api.get('/stories/8').catch(() => {});
        });

        // Then
        cy.wait('@shared').its('request.headers.authorization').should('eq', 'Bearer shared-token');
        cy.wait('@own').its('request.headers.authorization').should('eq', 'Bearer secret');
    });

    it('It shows the sheet of the campaign that is switched to', () => {
        // Given the party page of the local campaign, next to a synced one
        cy.intercept('GET', '**/stories/7', {statusCode: 500});
        cy.intercept('PUT', '**/stories/7', {statusCode: 500});
        visitWithStories({
            isPatron: false, stories: [ownedStory], page: 'party',
            blobs: {local: {sheet: {notes: 'Local notes'}}, _7: {sheet: {notes: 'Synced notes'}}},
        });
        cy.get('#notes').should('have.value', 'Local notes');

        // When
        cy.window().then(win => win.app.$bus.$emit('campaign-selected', '_7'));

        // Then
        cy.get('#notes').should('have.value', 'Synced notes');
    });

    it('It sends a reset of a synced campaign as deletes and newer versions', () => {
        // Given a synced campaign with versioned progress, and newer progress of another device on the server
        const pushes = [];
        cy.intercept('GET', '**/stories/7', {
            body: {
                ...ownedStory, updated_at: '2099-01-01T00:00:00Z', data: {
                    sheet: {edition: 1, reputation: 5, version: 5},
                    'scenario-gh-1': {state: 'complete', version: 8},
                    'character-abc': {name: 'Brute', version: 5},
                    'character-def': {name: 'Tinkerer', version: 1},
                    'diary-abc': {game: 'gh', date: 1, created: 1, updated: 1, text: 'Note', version: 5},
                    'diary-baseline-gh': {game: 'gh', date: 1, created: 1, updated: 1, baseline: true, version: 5},
                },
            },
        });
        cy.intercept('PUT', '**/stories/7', req => {
            const data = JSON.parse(req.body.data);
            pushes.push(data);
            req.reply({body: {...ownedStory, updated_at: '2099-01-01T00:00:00Z', data}});
        });
        visitWithStories({
            isPatron: false, stories: [ownedStory], page: 'settings', campaignId: '_7', blobs: {
                _7: {
                    sheet: {edition: 1, reputation: 5, version: 5},
                    'scenario-gh-1': {state: 'complete', version: 5},
                    'character-abc': {name: 'Brute', version: 5},
                    'diary-abc': {game: 'gh', date: 1, created: 1, updated: 1, text: 'Note', version: 5},
                    'diary-baseline-gh': {game: 'gh', date: 1, created: 1, updated: 1, baseline: true, version: 5},
                },
            },
        });
        cy.window().its('app.scenarios').should('exist');

        // When the campaign is reset
        cy.get('button').contains('Reset campaign').click();
        cy.get('.mdc-dialog--open button').contains('Clear all').click();

        // Then the server gets a delete for what is gone and a newer version of what is started again
        cy.wrap(pushes).should(pushes => {
            const data = pushes.at(-1) || {};
            expect(data['character-abc']).to.equal(null);
            expect(data['character-def']).to.equal(null);
            expect(data['diary-abc']).to.equal(null);
            expect(data.sheet.reputation).to.equal(0);
            expect(data.sheet.version).to.be.greaterThan(5);
            expect(data['scenario-gh-1'].state).to.equal('incomplete');
            expect(data['scenario-gh-1'].version).to.be.greaterThan(8);
            expect(data['diary-baseline-gh'].version).to.be.greaterThan(8);
        });
        // And the deletes are sent once: a later push would delete what another device made since
        cy.window().should(win => {
            expect(win.app.campaignData).not.to.have.property('character-abc');
            expect(JSON.parse(win.localStorage.getItem('_7'))).not.to.have.property('character-abc');
        });
    });

    it('It shares the local campaign from its card while a synced campaign is open', () => {
        // Given an open synced campaign next to a local campaign that once synced
        visitWithStories({
            isPatron: false, stories: [ownedStory], campaignId: '_7', blobs: {
                _7: {sheet: {notes: 'Synced'}},
                local: {sheet: {notes: 'Local', version: 4}, 'character-abc': null, floor_version: 4},
            },
        });

        // When the local campaign is shared
        cy.get('ul.grid > li').first().contains('a', 'Share').click();

        // Then the link holds the local campaign, without what only syncing needs
        cy.get('.mdc-dialog--open a[href*="shared"]').first().invoke('attr', 'href').should(href => {
            const data = LZString.decompressFromEncodedURIComponent(decodeURIComponent(href).match(/shared\/1\/local\/([^/]+)/)[1]);
            expect(data).to.include('Local');
            expect(data).not.to.include('Synced');
            expect(data).not.to.include('version');
            expect(data).not.to.include('character-abc');
        });
    });

    describe('Deleting campaigns', () => {
        it('It permanently deletes an owned campaign as a patron', () => {
            cy.intercept('DELETE', '**/stories/7', {statusCode: 204, body: ''}).as('deleteStory');
            visitWithStories({isPatron: true, stories: [ownedStory], page: 'settings', campaignId: '_7'});

            cy.get('[data-test=delete-campaign]').click();
            cy.get('.mdc-dialog--open').within(() => {
                cy.contains('Permanently delete "Doomed" for you and everyone it is shared with?');
                cy.contains('this cannot be undone');
                cy.contains('button', 'Confirm').click();
            });

            cy.wait('@deleteStory');
            cy.get('[data-test=delete-campaign]').should('not.exist');
            cy.window().then(win => {
                expect(JSON.parse(win.localStorage.getItem('stories'))).to.deep.equal([]);
                expect(JSON.parse(win.localStorage.getItem('campaignId'))).to.equal('local');
            });
        });

        it('It keeps the campaign when the deletion fails', () => {
            cy.intercept('DELETE', '**/stories/7', {statusCode: 403, body: {message: 'This action is unauthorized.'}}).as('deleteStory');
            visitWithStories({isPatron: true, stories: [ownedStory], page: 'settings', campaignId: '_7'});

            cy.get('[data-test=delete-campaign]').click();
            cy.get('.mdc-dialog--open').contains('button', 'Confirm').click();

            cy.wait('@deleteStory');
            cy.get('.toast').contains('Failed to delete the campaign');
            cy.get('[data-test=delete-campaign]').should('exist');
        });

        it('It does not offer deletion to non patrons', () => {
            visitWithStories({isPatron: false, stories: [ownedStory], page: 'settings', campaignId: '_7'});

            cy.contains('Reset campaign');
            cy.get('[data-test=delete-campaign]').should('not.exist');
        });

        it('It removes a shared campaign that was deleted by its owner', () => {
            const shared = {...ownedStory, id: 8, name: 'Gone', is_shared: true, token: 'shared-token'};
            cy.intercept('GET', '**/stories/8', {statusCode: 404, body: {message: 'No query results for model [App\\Models\\Story] 8'}});
            // Never played on this device, so there is no progress to offer to keep
            cy.visit('/');
            cy.window().then(win => win.localStorage.setItem('_8', JSON.stringify({})));
            visitWithStories({isPatron: false, stories: [shared]});

            cy.get('.toast').contains('"Gone" was deleted by its owner');
            cy.contains('li', 'Gone').should('not.exist');
            cy.get('.mdc-dialog--open').should('not.exist');
        });

        it('It shows a campaign name in a toast as plain text', () => {
            const shared = {...ownedStory, id: 8, name: '{{ 7 * 191 }} <b>Bold</b>', is_shared: true, token: 'shared-token'};
            cy.intercept('GET', '**/stories/8', {statusCode: 404, body: {message: 'No query results for model [App\\Models\\Story] 8'}});
            visitWithStories({isPatron: false, stories: [shared]});

            cy.get('.toast').contains('"{{ 7 * 191 }} <b>Bold</b>" was deleted by its owner');
            cy.get('.toast b').should('not.exist');
        });

        it('It offers to keep a deleted shared campaign as the local campaign', () => {
            // Given a shared campaign with progress on this device
            const shared = {...ownedStory, id: 8, name: 'Gone', is_shared: true, token: 'shared-token'};
            cy.intercept('GET', '**/stories/8', {statusCode: 404, body: {message: 'No query results for model [App\\Models\\Story] 8'}});
            cy.intercept('PUT', '**/stories/8', {statusCode: 404, body: {message: 'No query results for model [App\\Models\\Story] 8'}});
            utilities.startServer();
            cy.intercept('GET', '**/user', {statusCode: 500});
            cy.intercept('GET', '**/stories', {statusCode: 500});
            cy.visit('/');
            cy.window().then((win) => {
                win.localStorage.setItem('token', JSON.stringify('secret'));
                win.localStorage.setItem('user', JSON.stringify({id: 1, name: 'Test', email: 'a@b.c', is_patron: false}));
                win.localStorage.setItem('stories', JSON.stringify([shared]));
                win.localStorage.setItem('campaignId', JSON.stringify('_8'));
                win.localStorage.setItem('_8', JSON.stringify({sheet: {notes: 'Unsynced notes'}}));
            });

            // When its owner deleted it and the player keeps a copy
            cy.visit('/tracker/#/campaigns');
            cy.get('.mdc-dialog--open').within(() => {
                cy.contains('"Gone" was deleted by its owner');
                cy.contains('Keep a copy as the local campaign');
                cy.contains('button', 'Confirm').click();
            });

            // Then the progress is the local campaign
            cy.window().then(win => {
                expect(win.localStorage.getItem('_8')).to.be.null;
                expect(JSON.parse(win.localStorage.getItem('campaignId'))).to.equal('local');
                expect(JSON.parse(win.localStorage.getItem('local')).sheet.notes).to.equal('Unsynced notes');
            });
        });

        it('It keeps a shared campaign on a 404 that is not about the campaign', () => {
            const shared = {...ownedStory, id: 8, name: 'Kept', is_shared: true, token: 'shared-token'};
            cy.intercept('GET', '**/stories/8', {statusCode: 404, body: {message: 'Not Found'}}).as('findStory');
            visitWithStories({isPatron: false, stories: [shared]});

            cy.wait('@findStory');
            cy.contains('li', 'Kept').should('exist');
            cy.window().then(win => {
                expect(JSON.parse(win.localStorage.getItem('stories'))).to.have.length(1);
            });
        });
    });

    describe('Sharing and transferring', () => {
        const readOnlyShared = {...ownedStory, id: 8, name: 'Borrowed', is_shared: true, read_only: true, token: 'shared-token'};

        it('It shows the read-only warning instead of the transfer on a read-only campaign', () => {
            // Given a read-only shared campaign next to an owned one
            cy.intercept('GET', '**/stories/*', {statusCode: 500});

            visitWithStories({isPatron: false, stories: [ownedStory, readOnlyShared], campaignId: '_8'});
            cy.contains('li', 'Borrowed');

            // When its settings open
            cy.window().then(win => win.location.hash = '#/settings');

            // Then only the warning shows, without a crash
            cy.get('#copy').contains('Transfer campaign data is not available in read only mode.');
            cy.get('#copy button').should('not.exist');
        });

        it('It asks to confirm a transfer to the picked campaign', () => {
            // Given the settings of an owned campaign
            cy.intercept('GET', '**/stories/*', {statusCode: 500});
            visitWithStories({isPatron: false, stories: [ownedStory, readOnlyShared], campaignId: '_7'});
            cy.contains('li', 'Borrowed');
            cy.window().then(win => win.location.hash = '#/settings');

            // When the local campaign is picked as target and transferred to
            cy.get('#copy .copy-switch .mdc-select__anchor').click();
            cy.get('#copy .copy-switch li').contains('Local Campaign').click();
            cy.get('#copy button').contains('Transfer').click();

            // Then the transfer from Doomed to the local campaign is asked to be confirmed
            cy.get('.mdc-dialog--open')
                .contains('Are you sure you want to transfer all campaign data from Doomed to Local Campaign?');
        });

        it('It tells that a campaign could not be renamed and keeps its old name', () => {
            // Given a campaign that isn't open, and a server that fails to save
            cy.intercept('GET', '**/stories/*', {statusCode: 500});
            cy.intercept('PUT', '**/stories/7', {statusCode: 422, body: {message: 'Invalid'}}).as('rename');
            visitWithStories({isPatron: true, stories: [ownedStory]});

            // When it is renamed
            cy.contains('a', 'Edit').click();
            cy.get('.mdc-dialog--open input').clear().type('Renamed');
            cy.wait('@rename').its('request.body.name').should('equal', 'Renamed');

            // Then the failure is shown, and the campaign list has the name that is stored
            cy.get('.mdc-dialog--open').should('contain', 'Failed to save the name, try again later.');
            cy.contains('h3', 'Doomed').should('exist');
            cy.contains('h3', 'Renamed').should('not.exist');
            cy.window().then(win => expect(JSON.parse(win.localStorage.getItem('stories'))[0].name).to.equal('Doomed'));
        });

        it('It shows no failure of an earlier name once a later one is saved', () => {
            // Given a server that refuses the first name while the second one is still being saved
            cy.intercept('GET', '**/stories/*', {statusCode: 500});
            cy.intercept('PUT', '**/stories/7', req => req.body.name === 'First'
                ? req.reply({statusCode: 422, body: {message: 'Invalid'}, delay: 1500})
                : req.reply({body: {...ownedStory, name: req.body.name}, delay: 3000})).as('rename');
            visitWithStories({isPatron: true, stories: [ownedStory]});
            cy.contains('a', 'Edit').click();

            // When the campaign is renamed twice
            cy.get('.mdc-dialog--open input').clear().type('First');
            cy.get('@rename.all').should('have.length', 1);
            cy.get('.mdc-dialog--open input').clear().type('Second');
            cy.wait('@rename').its('response.statusCode').should('equal', 422);
            cy.wait('@rename').its('request.body.name').should('equal', 'Second');

            // Then the last name is stored and no failure is shown
            cy.contains('h3', 'Second').should('exist');
            cy.window().then(win => expect(JSON.parse(win.localStorage.getItem('stories'))[0].name).to.equal('Second'));
            cy.get('.mdc-dialog--open').should('not.contain', 'Failed to save the name');
        });

        // Transfers the progress of the open campaign to a synced campaign
        const target = {...ownedStory, id: 9, name: 'Target', read_only: false, updated_at: '2020-01-01T00:00:00Z'};
        function transferToTarget() {
            cy.intercept('GET', '**/stories/*', {statusCode: 500});
            visitWithStories({
                isPatron: true, stories: [ownedStory, target], page: 'settings', campaignId: '_7', blobs: {
                    _7: {sheet: {notes: 'Progress'}}, _9: {},
                },
            });
            cy.get('#copy .copy-switch .mdc-select__anchor').click();
            cy.get('#copy .copy-switch li').contains('Target').click();
            cy.get('#copy button').contains('Transfer').click();
            cy.get('.mdc-dialog--open button').contains('Transfer').click();
        }
        const storedNotes = win => JSON.parse(win.localStorage.getItem('_9')).sheet?.notes;

        it('It keeps a transfer to a synced campaign that the server fails to save, and sends it again', () => {
            // Given an open campaign with progress, and an empty one the server first fails to save
            const pushes = [];
            cy.intercept('PUT', '**/stories/9', req => {
                const data = JSON.parse(req.body.data);
                pushes.push(data);
                req.reply(pushes.length === 1 ? {statusCode: 500} : {body: {...target, data}});
            });

            // When it is transferred to the empty campaign
            transferToTarget();

            // Then this device has the progress, and the automatic retry sends it
            cy.wrap(pushes).should('have.length', 1);
            cy.window().should(win => expect(storedNotes(win)).to.equal('Progress'));
            cy.wrap(pushes, {timeout: 10000}).should(pushes => {
                expect(pushes).to.have.length(2);
                expect(pushes[1].sheet?.notes).to.equal('Progress');
            });
            cy.window().should(win => expect(storedNotes(win)).to.equal('Progress'));
        });

        it('It sends a transfer that failed to save after a page reload', () => {
            // Given a transfer the server failed to save
            cy.intercept('PUT', '**/stories/9', {statusCode: 500}).as('failed');
            transferToTarget();
            cy.wait('@failed');
            cy.window().should(win => expect(storedNotes(win)).to.equal('Progress'));

            // When the page is reloaded, and the server still has the empty campaign
            cy.intercept('GET', '**/stories', {body: {data: [ownedStory, target]}});
            cy.intercept('PUT', '**/stories/9', req => req.reply({body: {...target, data: JSON.parse(req.body.data)}})).as('saved');
            cy.reload();

            // Then the transferred progress is sent and kept
            cy.wait('@saved').then(({request}) => expect(JSON.parse(request.body.data).sheet?.notes).to.equal('Progress'));
            cy.window().should(win => expect(storedNotes(win)).to.equal('Progress'));
        });

        it('It keeps a transfer that fails to save when another device saves meanwhile', () => {
            // Given a transfer the server is slow to fail
            const pushes = [];
            const updates = {};
            cy.on('window:before:load', win => {
                win.Echo = {private: channel => ({listen: (event, callback) => updates[channel] = callback})};
            });
            cy.intercept('PUT', '**/stories/9', req => {
                const data = JSON.parse(req.body.data);
                pushes.push(data);
                req.reply(pushes.length === 1 ? {statusCode: 500, delay: 4000} : {body: {...target, data}});
            }).as('push');
            transferToTarget();
            cy.wrap(pushes).should('have.length', 1);

            // When another device saves that campaign before the failure
            cy.wrap(updates).should('have.property', 'story.9').then(update => update({story: {...target, data: {sheet: {notes: 'Remote'}}}}));

            // Then the transfer is sent again and kept
            cy.wait('@push').its('response.statusCode').should('equal', 500);
            cy.wait('@push').then(({request}) => expect(JSON.parse(request.body.data).sheet?.notes).to.equal('Progress'));
            cy.window().should(win => expect(storedNotes(win)).to.equal('Progress'));
        });

        it('It stores the notes of a scenario', () => {
            // Given a scenario of a cloud campaign
            cy.intercept('GET', '**/stories/*', {statusCode: 500});
            cy.intercept('PUT', '**/stories/*', {statusCode: 500});
            visitWithStories({isPatron: true, stories: [ownedStory], page: 'scenarios', campaignId: '_7'});
            cy.get('td').contains('#1 Black Barrow').click({scrollBehavior: 'center'});

            // When its notes are written
            cy.get('.mdc-dialog--open').contains('button', 'Notes').click();
            cy.get('#notes').type('Found the key').blur();

            // Then they are stored
            cy.window().then(win => {
                expect(win.app.scenarios.firstWhere('id', 1).notes).to.equal('Found the key');
            });
        });

        it('It keeps the game when an unpurchased one is picked', () => {
            // Given a cloud campaign with only Gloomhaven, and Frosthaven enabled
            cy.intercept('GET', '**/stories/*', {statusCode: 500});
            visitWithStories({isPatron: true, stories: [ownedStory], page: 'settings', campaignId: '_7'});
            cy.get('#fh-enabled').check();

            // When Frosthaven is picked
            cy.contains('button', /^\s*menu\s*$/).click();
            cy.get('.game-switch .mdc-select__anchor').click();
            cy.get('.game-switch li.fh').click();

            // Then unlocking it is offered and Gloomhaven stays selected
            cy.get('.mdc-dialog--open').contains('Unlock Frosthaven for a New Adventure');
            cy.window().its('app.game').should('eq', 'gh');
            cy.get('.game-switch .mdc-select__selected-text').should('contain', 'Gloomhaven');
        });

        it('It sets up the transfer again after visiting a read-only campaign', () => {
            // Given the settings of an owned campaign next to a read-only one
            cy.intercept('GET', '**/stories/*', {statusCode: 500});
            visitWithStories({isPatron: false, stories: [ownedStory, readOnlyShared], campaignId: '_7'});
            cy.contains('li', 'Borrowed');
            cy.window().then(win => win.location.hash = '#/settings');
            cy.get('#copy button').contains('Transfer');

            // When the player switches to the read-only campaign and back
            cy.window().then(win => win.app.$bus.$emit('campaign-selected', '_8'));
            cy.get('#copy').contains('Transfer campaign data is not available in read only mode.');
            cy.window().then(win => win.app.$bus.$emit('campaign-selected', '_7'));

            // Then the target select works on the new element
            cy.get('#copy .copy-switch .mdc-select__anchor').click();
            cy.get('#copy .copy-switch').should('have.class', 'mdc-select--activated');
        });

        it('It does not request share links for a shared campaign', () => {
            // Given the selected campaign is shared with this player
            let linkRequests = 0;
            cy.intercept('GET', '**/stories/*/links', (req) => {
                linkRequests++;
                req.reply({statusCode: 401, body: {message: 'Unauthenticated.'}});
            });
            cy.intercept('GET', '**/stories/*', {statusCode: 500});
            visitWithStories({isPatron: false, stories: [readOnlyShared], campaignId: '_8'});
            cy.contains('li', 'Borrowed');

            // When the player shares it from the menu
            // The drawer is closed; the campaign list has a Share link of its own
            cy.get('.mdc-drawer').contains('a', 'Share').click({force: true});

            // Then the modal explains only the owner can share it
            cy.get('.mdc-dialog--open').contains("You are not the owner of this campaign, you can't share it with others.");
            cy.then(() => expect(linkRequests).to.equal(0));
        });

        describe('Revoked access', () => {
            const revoked = {statusCode: 401, body: {message: 'Unauthenticated.'}};
            const toastText = 'Your access to this campaign was revoked, ask the campaign owner for the new link.';

            it('It tells an edit player their access was revoked and keeps the local progress', () => {
                // Given an edit player whose link was reset
                const editShared = {...ownedStory, id: 8, name: 'Borrowed', is_shared: true, read_only: false, token: 'old-token', updated_at: '2026-06-01T00:00:00Z', data: {sheet: {notes: 'Local notes'}}};
                cy.intercept('GET', '**/stories/8', {body: {...editShared, data: {}, updated_at: '2026-01-01T00:00:00Z'}});
                let pushes = 0;
                cy.intercept('PUT', '**/stories/8', req => {
                    pushes++;
                    req.reply(revoked);
                });

                // When the app pushes the newer local copy
                visitWithStories({isPatron: false, stories: [editShared], campaignId: '_8', blobs: {_8: editShared.data}});

                // Then the toast says so, the progress stays and the save is not retried
                cy.get('.toast').contains(toastText);
                cy.then(() => expect(pushes).to.equal(1));
                cy.window().then(win => {
                    const stored = JSON.parse(win.localStorage.getItem('stories'));
                    expect(stored).to.have.length(1);
                    expect(stored[0].token).to.equal('old-token');
                    expect(JSON.parse(win.localStorage.getItem('_8')).sheet.notes).to.equal('Local notes');
                });
            });

            it('It tells a read-only player their access was revoked', () => {
                // Given a read-only player whose link was reset
                cy.intercept('GET', '**/stories/8', revoked);

                // When the app loads the campaign
                visitWithStories({isPatron: false, stories: [readOnlyShared], campaignId: '_8'});

                // Then the toast says so and the campaign stays on the device
                cy.get('.toast').contains(toastText);
                cy.contains('li', 'Borrowed').should('exist');
            });
        });

        it('It closes the share modal with a toast when the share links fail', () => {
            // Given the server refuses the links, as with an expired login
            cy.intercept('GET', '**/stories/7/links', {statusCode: 401, body: {message: 'Unauthenticated.'}}).as('links');
            cy.intercept('GET', '**/stories/*', {statusCode: 500});
            visitWithStories({isPatron: false, stories: [ownedStory], campaignId: '_7'});

            // When the player shares the campaign
            cy.contains('li', 'Doomed').contains('Share').click();

            // Then a toast says so and the modal closes
            cy.wait('@links');
            cy.get('.toast').contains('Could not update the share link, try again later.');
            cy.get('.mdc-dialog--open').should('not.exist');
        });

        describe('Share links', () => {
            const editLink = {id: 1, read_only: false, token: 'EditToken0123456789abcdefghijkl', fingerprint: 'aaaa1111'};
            const readOnlyLink = {id: 2, read_only: true, token: 'ReadToken0123456789abcdefghijkl', fingerprint: 'bbbb2222'};

            function openShareModal(links) {
                cy.intercept('GET', '**/stories/7/links', {body: {data: links}}).as('links');
                cy.intercept('GET', '**/stories/*', {statusCode: 500});
                visitWithStories({isPatron: false, stories: [ownedStory], campaignId: '_7'});
                cy.contains('li', 'Doomed').contains('Share').click();
                cy.wait('@links');
            }

            it('It shows the edit link with a QR code', () => {
                // When the owner opens the share modal
                openShareModal([editLink]);

                // Then the edit link and its QR code are shown
                cy.get('.mdc-dialog--open').within(() => {
                    cy.get('.share-link').should('have.length', 1);
                    cy.get('.share-link-url').should('have.text', Cypress.config('baseUrl') + '/tracker/?join=' + editLink.token + '#/campaigns');
                    cy.get('.qr-code').should('have.attr', 'src').and('match', /^data:image\/png;base64,/);
                    cy.get('#read-only').should('not.be.checked');
                });

                // When the owner hovers the info icon
                cy.get('.mdc-dialog--open .share-link-info').trigger('mouseenter');

                // Then it explains how long the link works
                cy.get('.tippy-content').should('have.text', 'The link works as long as the campaign license runs, also in private windows. Resetting a link stops it and signs out everyone who joined with it.');
            });

            it('It fits the share modal on a phone', () => {
                // Given a phone-width screen
                cy.viewport(360, 740);

                // When the owner opens the share modal
                openShareModal([editLink]);

                // Then the link and its actions stay inside the dialog
                cy.get('.mdc-dialog--open .share-link-reset').should($reset => {
                    expect($reset[0].getBoundingClientRect().left).to.be.greaterThan(0);
                });
                cy.get('.mdc-dialog--open .mdc-dialog__content').should($content => {
                    expect($content[0].scrollWidth).to.equal($content[0].clientWidth);
                });
            });

            it('It copies the link', () => {
                // Given the share modal
                openShareModal([editLink]);

                // When the owner copies the link
                let copied;
                cy.window().then(win => {
                    cy.stub(win.navigator.clipboard, 'writeText').callsFake(text => {
                        copied = text;
                        return Promise.resolve();
                    });
                });
                cy.get('.mdc-dialog--open .share-link-copy').click();

                // Then the link is copied and it says so
                cy.get('.tippy-box').contains('Copied');
                cy.then(() => expect(copied).to.equal(Cypress.config('baseUrl') + '/tracker/?join=' + editLink.token + '#/campaigns'));
            });

            it('It resets a link to a new token', () => {
                // Given the share modal
                cy.intercept('POST', '**/stories/7/links/1/reset', {body: {data: {...editLink, token: 'NewToken0123456789abcdefghijkl'}}}).as('reset');
                openShareModal([editLink]);

                // When the owner resets the link
                cy.get('.mdc-dialog--open .share-link-reset').click();
                cy.contains('.mdc-dialog--open', 'The old link stops working');
                cy.contains('.mdc-dialog--open button', 'Confirm').click();

                // Then the link has the new token
                cy.wait('@reset');
                cy.get('.toast').contains(/^Link reset, share the new link with your party members\.$/);
                cy.get('.mdc-dialog--open .share-link-url').should('have.text', Cypress.config('baseUrl') + '/tracker/?join=NewToken0123456789abcdefghijkl#/campaigns');
            });

            it('It replaces an existing link that can no longer be shown, keeping who already joined', () => {
                // Given the share modal for links created earlier, whose tokens the server no longer has
                cy.intercept('POST', '**/stories/7/links/2/reset', req => {
                    expect(req.body).to.deep.equal({keep_sessions: true});
                    req.reply({body: {data: {...readOnlyLink, token: 'NewRead0123456789abcdefghijklm', fingerprint: 'eeee5555'}}});
                }).as('replace');
                openShareModal([{...editLink, token: null}, {...readOnlyLink, token: null}]);

                // When the owner shows the read-only link
                cy.get('.mdc-dialog--open #read-only').check({force: true});

                // Then it says the link exists but can't be shown, without a link, QR code or share icons
                cy.get('.mdc-dialog--open .share-link[data-read-only=true]').within(() => {
                    cy.contains('This link was shared before and can\'t be shown again.');
                    cy.get('.share-link-reset').should('exist');
                    cy.get('.share-link-url, .qr-code, a[href^="sms:"]').should('not.exist');
                });

                // When the owner creates a new link
                cy.get('.mdc-dialog--open .share-link-replace').click();

                // Then the new link is shown with its QR code and share icons, without asking or a reset toast
                cy.wait('@replace');
                cy.get('.mdc-dialog--open .share-link[data-read-only=true]').within(() => {
                    cy.get('.share-link-url').should('have.text', Cypress.config('baseUrl') + '/tracker/?join=NewRead0123456789abcdefghijklm#/campaigns');
                    cy.get('.qr-code').should('have.attr', 'src').and('match', /^data:image\/png;base64,/);
                    cy.get('a[href^="sms:"]').should('exist');
                });
                cy.get('.toast').should('not.exist');

                // And the edit link still can't be shown
                cy.get('.mdc-dialog--open #read-only').uncheck({force: true});
                cy.get('.mdc-dialog--open .share-link[data-read-only=false] .share-link-replace').should('exist');
            });

            it('It still shows a created link after closing and reopening the modal', () => {
                // Given the owner saw the newly created edit link
                openShareModal([editLink]);
                cy.get('.mdc-dialog--open .share-link-url').should('have.text', editUrl());

                // When the owner closes and reopens the modal, and the server no longer returns the token
                cy.intercept('GET', '**/stories/7/links', {body: {data: [{...editLink, token: null}]}}).as('linksAgain');
                cy.get('.mdc-dialog--open').type('{esc}');
                cy.get('.mdc-dialog--open').should('not.exist');
                cy.contains('li', 'Doomed').contains('Share').click();
                cy.wait('@linksAgain');

                // Then the link and its QR code are still shown
                cy.get('.mdc-dialog--open .share-link-url').should('have.text', editUrl());
                cy.get('.mdc-dialog--open .qr-code').should('exist');
                cy.get('.mdc-dialog--open .share-link-existing').should('not.exist');
            });

            it('It does not show a remembered link that was reset elsewhere', () => {
                // Given the owner saw the newly created edit link
                openShareModal([editLink]);
                cy.get('.mdc-dialog--open .share-link-url').should('have.text', editUrl());

                // When the link was reset on another device and the owner reopens the modal
                cy.intercept('GET', '**/stories/7/links', {body: {data: [{...editLink, token: null, fingerprint: 'cccc3333'}]}}).as('linksAgain');
                cy.get('.mdc-dialog--open').type('{esc}');
                cy.get('.mdc-dialog--open').should('not.exist');
                cy.contains('li', 'Doomed').contains('Share').click();
                cy.wait('@linksAgain');

                // Then it says the link can't be shown instead of showing the dead one
                cy.get('.mdc-dialog--open .share-link-existing').should('exist');
                cy.get('.mdc-dialog--open .share-link-url').should('not.exist');
            });

            it('It resets an existing link that can no longer be shown, signing everyone out', () => {
                // Given the share modal for an edit link created earlier
                cy.intercept('POST', '**/stories/7/links/1/reset', req => {
                    expect(req.body).to.deep.equal({keep_sessions: false});
                    req.reply({body: {data: {...editLink, token: 'NewToken0123456789abcdefghijkl', fingerprint: 'dddd4444'}}});
                }).as('reset');
                openShareModal([{...editLink, token: null}]);

                // When the owner resets it and confirms
                cy.get('.mdc-dialog--open .share-link-reset').click();
                cy.contains('.mdc-dialog--open', 'The old link stops working');
                cy.contains('.mdc-dialog--open button', 'Confirm').click();

                // Then the new link is shown with its QR code and share icons, and the reset toast appears
                cy.wait('@reset');
                cy.get('.toast').contains(/^Link reset, share the new link with your party members\.$/);
                cy.get('.mdc-dialog--open .share-link').within(() => {
                    cy.get('.share-link-existing').should('not.exist');
                    cy.get('.share-link-url').should('have.text', Cypress.config('baseUrl') + '/tracker/?join=NewToken0123456789abcdefghijkl#/campaigns');
                    cy.get('.qr-code').should('have.attr', 'src').and('match', /^data:image\/png;base64,/);
                    cy.get('img[alt]').not('.qr-code').then(icons => [...icons].map(icon => icon.alt))
                        .should('deep.equal', ['whatsapp', 'email', 'messages']);
                });
            });

            it('It keeps the link and shows a toast when resetting fails', () => {
                // Given the server refuses the reset
                cy.intercept('POST', '**/stories/7/links/1/reset', {statusCode: 500}).as('reset');
                openShareModal([editLink]);

                // When the owner resets the link
                cy.get('.mdc-dialog--open .share-link-reset').click();
                cy.contains('.mdc-dialog--open button', 'Confirm').click();

                // Then a toast says so and the old link stays
                cy.wait('@reset');
                cy.get('.toast').contains('Could not update the share link, try again later.');
                cy.get('.mdc-dialog--open .share-link-url').should('have.text', Cypress.config('baseUrl') + '/tracker/?join=' + editLink.token + '#/campaigns');
            });

            const editUrl = () => Cypress.config('baseUrl') + '/tracker/?join=' + editLink.token + '#/campaigns';
            const readOnlyUrl = () => Cypress.config('baseUrl') + '/tracker/?join=' + readOnlyLink.token + '#/campaigns';

            // Fails the test on any DELETE, as unticking must keep the read-only link
            function failOnDelete() {
                cy.intercept('DELETE', '**/stories/7/links/*', req => {
                    throw new Error('Unexpected DELETE ' + req.url);
                });
            }

            it('It shows the edit link when a read-only link already exists', () => {
                // Given the share modal for a campaign with both links
                failOnDelete();

                // When the owner opens it
                openShareModal([editLink, readOnlyLink]);

                // Then only the edit link is shown and the box is unticked
                cy.get('.mdc-dialog--open .share-link').should('have.length', 1);
                cy.get('.mdc-dialog--open .share-link[data-read-only=false] .share-link-url').should('have.text', editUrl());
                cy.get('.mdc-dialog--open #read-only').should('not.be.checked');
            });

            it('It creates the read-only link once and keeps it when unticked', () => {
                // Given the share modal with only an edit link
                cy.intercept('POST', '**/stories/7/links', (req) => {
                    expect(req.body).to.deep.equal({read_only: true});
                    req.reply({body: {data: readOnlyLink}});
                }).as('create');
                failOnDelete();
                openShareModal([editLink]);

                // When the owner ticks the box
                cy.get('.mdc-dialog--open #read-only').check({force: true});

                // Then only the read-only link is shown, with the share icons and without a second copy icon
                cy.wait('@create');
                cy.get('.mdc-dialog--open .share-link').should('have.length', 1);
                cy.get('.mdc-dialog--open .share-link[data-read-only=true] .share-link-url').should('have.text', readOnlyUrl());
                cy.get('.mdc-dialog--open .share-link[data-read-only=true] .qr-code').should('have.attr', 'src').and('match', /^data:image\/png;base64,/);
                cy.get('.mdc-dialog--open .share-link img[alt]').not('.qr-code')
                    .then(icons => [...icons].map(icon => icon.alt))
                    .should('deep.equal', ['whatsapp', 'email', 'messages']);
                cy.get('.mdc-dialog--open .share-link a[href^="sms:"]').should('not.have.attr', 'target');
                cy.get('.mdc-dialog--open .share-link a[href^="sms:"]')
                    .should('have.attr', 'href', 'sms:?&body=' + encodeURIComponent('Join my campaign') + '%0A' + encodeURIComponent(readOnlyUrl()));

                // When the owner unticks it
                cy.get('.mdc-dialog--open #read-only').uncheck({force: true});

                // Then the edit link is shown again
                cy.get('.mdc-dialog--open .share-link').should('have.length', 1);
                cy.get('.mdc-dialog--open .share-link[data-read-only=false] .share-link-url').should('have.text', editUrl());

                // When the owner ticks it again
                cy.get('.mdc-dialog--open #read-only').check({force: true});

                // Then the existing read-only link is shown without creating another one
                cy.get('.mdc-dialog--open .share-link[data-read-only=true] .share-link-url').should('have.text', readOnlyUrl());
                cy.get('@create.all').should('have.length', 1);
            });

            it('It resets the read-only link that is shown', () => {
                // Given the share modal with the read-only link shown
                cy.intercept('POST', '**/stories/7/links/2/reset', {body: {data: {...readOnlyLink, token: 'NewRead0123456789abcdefghijklm'}}}).as('reset');
                openShareModal([editLink, readOnlyLink]);
                cy.get('.mdc-dialog--open #read-only').check({force: true});

                // When the owner resets it and confirms
                cy.get('.mdc-dialog--open .share-link-reset').click();
                cy.contains('.mdc-dialog--open button', 'Confirm').click();

                // Then the read-only link has the new token
                cy.wait('@reset');
                cy.get('.mdc-dialog--open .share-link[data-read-only=true] .share-link-url')
                    .should('have.text', Cypress.config('baseUrl') + '/tracker/?join=NewRead0123456789abcdefghijklm#/campaigns');
            });

            it('It unticks read-only again when creating it fails', () => {
                // Given the share modal
                cy.intercept('POST', '**/stories/7/links', {statusCode: 500}).as('create');
                openShareModal([editLink]);

                // When the server refuses the read-only link
                cy.get('.mdc-dialog--open #read-only').check({force: true});
                cy.wait('@create');

                // Then a toast says so, the box is unticked again and the edit link is shown
                cy.get('.toast').contains('Could not update the share link, try again later.');
                cy.get('.mdc-dialog--open #read-only').should('not.be.checked');
                cy.get('.mdc-dialog--open .share-link[data-read-only=false] .share-link-url').should('have.text', editUrl());
            });
        });
    });

    describe('Syncing campaigns', () => {
        const remote = {id: 8, name: 'Synced', data: {}, games: ['gh'], expires_at: '2099-01-01', updated_at: '2026-01-01T00:00:00Z'};

        // A shared campaign edited on this device after the server copy: loading it PUTs the local progress.
        function visitWithNewerLocalProgress() {
            utilities.startServer();
            cy.intercept('GET', '**/user', {statusCode: 500});
            cy.intercept('GET', '**/stories', {statusCode: 500});
            cy.intercept('GET', '**/stories/8', {body: remote});
            cy.visit('/');
            cy.window().then((win) => {
                win.localStorage.setItem('token', JSON.stringify('secret'));
                win.localStorage.setItem('user', JSON.stringify({id: 1, name: 'Test', email: 'a@b.c', is_patron: false}));
                win.localStorage.setItem('stories', JSON.stringify([{
                    ...remote, is_shared: true, read_only: false, token: 'shared-token', hash: 'x',
                    updated_at: '2026-06-01T00:00:00Z', data: {sheet: {notes: 'Unsynced notes'}}
                }]));
                win.localStorage.setItem('campaignId', JSON.stringify('_8'));
                win.localStorage.setItem('_8', JSON.stringify({sheet: {notes: 'Unsynced notes'}}));
            });
            cy.visit('/tracker/#/campaigns');
        }

        it('It sends the client version with API requests', () => {
            // Given the API accepts the update
            cy.intercept('PUT', '**/stories/8', {body: {...remote, updated_at: '2026-06-01T00:00:00Z'}}).as('updateStory');

            // When the local progress is synced
            visitWithNewerLocalProgress();

            // Then the request carries the release version
            cy.wait('@updateStory').its('request.headers').then((headers) => {
                expect(headers['x-client-version']).to.match(/^\d+\.\d+\.\d+$/);
                cy.log(`PUT stories/8 X-Client-Version: ${headers['x-client-version']}`);
            });
            cy.screenshot('x-client-version-header', {capture: 'runner'});
        });

        it('It reloads once and then asks to update when the API refuses the outdated version', () => {
            // Given the API refuses this version
            cy.intercept('PUT', '**/stories/8', {statusCode: 426, body: {message: 'Upgrade Required'}}).as('updateStory');
            let loads = 0;
            // The sync can reload before the first page's load event, which then never fires: count page starts.
            cy.on('window:before:load', (win) => win.location.pathname.startsWith('/tracker') && loads++);

            // When the local progress is synced
            visitWithNewerLocalProgress();

            // Then the app reloads for the new build, is refused again and asks to update, keeping the local progress
            cy.wait('@updateStory');
            cy.wait('@updateStory');
            cy.contains('.toast', 'This version of the app is outdated');
            cy.window().then((win) => {
                expect(loads).to.equal(2);
                expect(JSON.parse(win.localStorage.getItem('_8')).sheet.notes).to.equal('Unsynced notes');
                expect(JSON.parse(win.localStorage.getItem('stories'))[0].data.sheet.notes).to.equal('Unsynced notes');
            });
            cy.screenshot('426-reload-then-update-toast', {capture: 'runner'});
        });
    });

    describe('Syncing', () => {
        const story = {id: 1, name: 'Synced', data: {}, expires_at: '2099-01-01'};

        // A cloud campaign on the party page; broadcasts go to win.storyUpdated instead of Pusher.
        function visitCloudCampaign(get = {statusCode: 200, body: story}) {
            cy.intercept('GET', '**/stories/1', get).as('get');
            cy.visit('/tracker/#/party', {
                onBeforeLoad: (win) => {
                    win.localStorage.setItem('campaignId', JSON.stringify('_1'));
                    win.localStorage.setItem('stories', JSON.stringify([story]));
                    win.Echo = {private: () => ({listen: (event, callback) => win.storyUpdated = callback})};
                }
            });
            cy.window().should('have.property', 'storyUpdated');
        }

        const notesOf = (request) => JSON.parse(request.body.data).sheet.notes;

        it('It sends one PUT for several quick edits', () => {
            // Given a cloud campaign
            cy.intercept('PUT', '**/stories/1', {statusCode: 200, body: story}).as('put');
            visitCloudCampaign();

            // When the notes are edited three times in a row
            cy.get('#notes').type('a').blur().type('b').blur().type('c').blur();

            // Then one PUT holds the last state
            cy.wait('@put').then(({request}) => expect(notesOf(request)).to.eq('abc'));
            cy.get('.toast').contains('Progress saved!');
            cy.get('@put.all').should('have.length', 1);
        });

        [423, 429, 500].forEach((status) => {
            it(`It retries a save that failed with ${status}`, () => {
                // Given the server fails the first save
                let puts = 0;
                cy.intercept('PUT', '**/stories/1', (req) => req.reply(puts++ ? {statusCode: 200, body: story} : {statusCode: status, body: {message: 'Busy'}})).as('put');
                visitCloudCampaign();

                // When the notes are edited
                cy.get('#notes').type('Retried').blur();

                // Then the save is sent again and succeeds
                cy.wait('@put').its('response.statusCode').should('eq', status);
                cy.wait('@put').then(({request}) => expect(notesOf(request)).to.eq('Retried'));
                cy.get('.toast').contains('Progress saved!');
            });
        });

        it('It does not retry a forbidden save', () => {
            // Given the server refuses the save
            cy.intercept('PUT', '**/stories/1', {statusCode: 403, body: {message: 'This action is unauthorized.'}}).as('put');
            visitCloudCampaign();

            // When the notes are edited
            cy.get('#notes').type('Refused').blur();

            // Then it is sent once
            cy.wait('@put');
            cy.get('.toast').contains('Failed to save progress');
            cy.wait(3000); // longer than the first retry delay (2 s), to show none follows
            cy.get('@put.all').should('have.length', 1);
        });

        it('It keeps an unsynced edit when another device saves', () => {
            // Given an edit the server failed to save
            cy.intercept('PUT', '**/stories/1', {statusCode: 500, body: {message: 'Error'}}).as('put');
            visitCloudCampaign();
            cy.get('#notes').type('Unsynced').blur();
            cy.wait('@put');

            // When another device saves
            cy.window().then((win) => win.storyUpdated({story: {...story, data: {sheet: {notes: 'Remote'}}}}));

            // Then the edit is pushed again and not overwritten
            cy.wait('@put');
            cy.window().its('app.campaignData.sheet.notes').should('eq', 'Unsynced');
            cy.get('@get.all').should('have.length', 0);
        });

        it('It ignores an update of a shared campaign unlinked on this device', () => {
            // Given a shared campaign the player unlinked
            const shared = {...story, is_shared: true};
            cy.intercept('GET', '**/stories/1', {body: shared});
            cy.intercept('PUT', '**/stories/1', {body: shared});
            cy.visit('/tracker/#/campaigns', {
                onBeforeLoad: (win) => {
                    win.localStorage.setItem('campaignId', JSON.stringify('_1'));
                    win.localStorage.setItem('stories', JSON.stringify([{...shared, token: 'link-token'}]));
                    win.Echo = {private: () => ({listen: (event, callback) => win.storyUpdated = callback})};
                }
            });
            // The boot sync marks it unsynced until saved, and unsynced campaigns skip updates.
            cy.get('.toast').contains('Progress saved!');
            cy.contains('Unlink').click();
            cy.window().its('app.campaignId').should('eq', 'local');
            cy.window().then((win) => cy.spy(win.app.storyRepository, 'replaceStory').as('replaceStory'));

            // When another device saves it
            cy.window().then((win) => win.storyUpdated({story: {...shared, data: {sheet: {notes: 'Remote'}}}}));

            // Then it is not stored again (the old code threw here)
            cy.get('@replaceStory').should('have.returned', null);
            cy.window().then((win) => {
                expect(JSON.parse(win.localStorage.getItem('stories'))).to.deep.equal([]);
                expect(win.localStorage.getItem('_1')).to.equal(null);
            });
        });

        it('It refetches once for a burst of updates, and once more after a rate limit', () => {
            // Given a cloud campaign whose first refetch is rate limited
            let gets = 0;
            visitCloudCampaign((req) => req.reply(gets++ ? {statusCode: 200, body: story} : {statusCode: 429, body: {}}));

            // When five updates arrive at once
            cy.window().then((win) => [1, 2, 3, 4, 5].forEach(() => win.storyUpdated({})));

            // Then one GET is sent, and after the rate limit one more
            cy.wait('@get').its('response.statusCode').should('eq', 429);
            cy.get('@get.all').should('have.length', 1);
            cy.wait('@get', {timeout: 15000}).its('response.statusCode').should('eq', 200);
        });
    });
});
