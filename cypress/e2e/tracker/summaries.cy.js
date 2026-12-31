import utilities from "../utilities";

describe('Story summaries', () => {

    it('It shows the summary of every started story arc and opens their scenarios', () => {
        // Given no story has started
        cy.visit('/tracker/#/summaries');
        cy.get('#summaries').contains('Complete a scenario to start your story.');
        cy.get('#summaries .arc').should('not.exist');

        // When a scenario is completed
        cy.visit('/tracker');
        utilities.completeScenario(1);

        cy.contains('button', /^\s*menu\s*$/).click();
        cy.get('.mdc-drawer--open').contains('Story summaries').click();
        cy.location('hash').should('eq', '#/summaries');
        // In Cypress the drawer stays open after navigating and covers the page
        cy.reload();

        cy.get('#summaries .arc').first().within(() => {
            cy.get('h2').should('have.text', "The Merchant's Request");
            cy.contains('Jekserah');
            cy.get('button').contains('1').click();
        });
        cy.get('.mdc-dialog--open').contains('Black Barrow');
    });

    it('It opens on the diary while the mouse moves before the campaign has loaded', () => {
        // Given a campaign with scenario 1 completed, whose load is held up by the server
        cy.visit('/tracker');
        utilities.completeScenario(1);
        let release;
        cy.intercept('GET', '**/user', req => new Promise(resolve => release = resolve).then(() => req.reply({statusCode: 500})));
        cy.intercept('GET', '**/stories', {body: {data: []}});
        cy.window().then(win => win.localStorage.setItem('token', '"token"'));
        cy.visit('/tracker/#/diary');
        // Only the hash changed, so load the page anew
        cy.reload();
        cy.wrap(null).should(() => expect(release).to.be.a('function'));
        cy.contains('nav a', 'Diary').should('have.class', 'text-white');

        // When the mouse moves
        cy.window().then(win => {
            expect(win.app.quests).to.equal(null);
            cy.spy(win.console, 'error').as('consoleError');
        });
        cy.get('body').trigger('mousemove');

        // Then nothing fails, and the arcs show once loaded
        cy.window().its('app.hasMouse').should('eq', true).then(() => release());
        cy.get('@consoleError').should('not.have.been.called');
        cy.window().then(win => win.location.hash = '#/summaries');
        cy.get('#summaries .arc h2').should('have.text', "The Merchant's Request");
    });

    it('It names Forgotten Circles arcs after their scenario', () => {
        cy.visit('/tracker');
        utilities.switchGame('fc');
        utilities.completeScenario(96);

        cy.visit('/tracker/#/summaries');

        cy.get('#summaries .arc h2').should('have.text', 'Unexpected Visitors');
        cy.get('#summaries').contains('Cassandra');
    });

    it('It keeps a diary of what a completion caused, forgets an undone one and holds a note on it', () => {
        // Given a new campaign
        cy.visit('/tracker');

        // When scenario 1 is completed, scenario 2 is completed and undone, and a note is added
        utilities.completeScenario(1);
        utilities.completeScenario(2);
        utilities.incompleteScenario(2);
        cy.visit('/tracker/#/summaries');
        cy.contains('button', /^\s*menu\s*$/).click();
        cy.get('a[href="#/diary"]').click();
        cy.contains('nav a', 'Diary').should('have.class', 'text-white');
        // In Cypress the drawer stays open after navigating and covers the page
        cy.reload();
        cy.get('[data-test=diary-chapter-edit]').click();
        cy.get('[data-test=diary-chapter-edit]').should('not.exist');
        cy.get('[data-test=diary-edit] textarea').type('Black Barrow cleared on the second try');
        cy.get('[data-test=diary-save]').click();

        // Then scenario 1 starts a chapter with what it caused and its note, and the undone completion is gone
        cy.get('#diary .chapter').should('have.length', 1).first().within(() => {
            cy.get('h2').should('contain.text', '#1 Black Barrow');
            cy.get('[data-test=diary-line]').should('have.length', 1);
            cy.get('[data-test=diary-line]').first()
                .should('contain.text', 'Completed')
                .and('contain.text', 'Black Barrow')
                .and('contain.text', 'Gained First Steps')
                .and('contain.text', 'Unlocked')
                .and('contain.text', 'Barrow Lair');
            cy.get('[data-test=diary-line] button.complete').should('have.text', '1');
            cy.get('[data-test=diary-note]').should('have.text', 'Black Barrow cleared on the second try');
        });
        cy.get('#diary').should('not.contain.text', 'Completed #2');

        // When the chapter is about to be deleted
        cy.get('[data-test=diary-chapter-edit]').click();
        cy.get('[data-test=diary-delete]').click();

        // Then the dialog says how many lines go and that the campaign stays; cancelled, nothing goes
        cy.get('.mdc-dialog--open').should('contain.text', 'Removes this entry and its 3 lines from the diary.')
            .and('contain.text', "Your campaign doesn't change: completed scenarios stay completed.");
        cy.get('.mdc-dialog--open [data-mdc-dialog-action=no]').click();
        cy.get('[data-test=diary-cancel]').click();
        cy.get('#diary .chapter [data-test=diary-line]').should('have.length', 1);

        // When notes are hidden in the filter
        cy.get('[data-test=diary-filter]').click();
        cy.get('[data-test=diary-filter-notes]').click();

        // Then the note is hidden but not its line, the filter shows it's on, and it stays hidden on this device
        cy.get('[data-test=diary-note]').should('not.exist');
        cy.get('[data-test=diary-line]').should('contain.text', 'Black Barrow');
        cy.get('[data-test=diary-filter]').should('have.class', 'text-primary');
        utilities.store().then(store => expect(JSON.parse(store.getItem('diaryHidden'))).to.deep.equal(['notes']));

        // When a gained achievement is clicked
        cy.contains('[data-test=diary-line] a', 'First Steps').click();

        // Then it opens
        cy.get('.mdc-dialog--open').should('contain.text', 'First Steps');

        // When Forgotten Circles, played on the same campaign, is opened (the reload closes the achievement)
        cy.reload();
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        cy.visit('/tracker/#/diary');

        // Then it shows the same diary, without a baseline of its own
        cy.contains('#diary .chapter h2', '#1 Black Barrow').should('exist');
        cy.window().its('app.campaignData').should('not.have.key', 'diary-baseline-fc');
    });

    it('It names the conclusion decision in the diary by its text', () => {
        // Given Forgotten Circles scenario 100 is unlocked
        cy.visit('/tracker');
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({
            ...JSON.parse(win.localStorage.getItem('local') || '{}'),
            'scenario-fc-96': {state: 'complete'},
            'scenario-fc-97': {state: 'complete'},
            'scenario-fc-100': {state: 'incomplete'},
        })));
        cy.reload();
        cy.visit('/tracker/#/story');

        // When it is completed with the third option shown, which is stored as 5
        utilities.openScenario(100);
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('label').contains('All enemies are killed: “Curious Gear”').click();
        cy.get('.mdc-dialog--open button').contains('Choose').click();
        utilities.closeModel();
        cy.window().its('app.campaignData.scenario-fc-100.promptChoice').should('eq', 5);

        // Then the diary names the option instead of its id
        cy.visit('/tracker/#/diary');
        cy.reload();
        cy.get('#diary').should('contain.text', 'Conclusion decision: All enemies are killed: “Curious Gear”')
            .and('not.contain.text', 'Conclusion decision: 5');
    });

    it('It starts an older campaign with a baseline and keeps the diary in a share link', () => {
        // Given a campaign from before the diary, with a completed scenario, a drawn event and a chapter split out of the baseline
        cy.visit('/tracker');
        cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({
            'scenario-gh-1': {state: 'complete'},
            sheet: {eventHistory: [{card: 'C-12', choice: 'A', removed: false, date: '2026-10-01T19:30:00.000Z'}]},
            'diary-split': {game: 'gh', date: 1, created: 1, updated: 1, split: true, changes: [{t: 'prosperity', s: '', f: 0, v: 1}]},
        })));

        // When it is opened
        cy.visit('/tracker/#/diary');
        cy.reload();

        // Then everything so far is one baseline entry and the draw keeps its date
        cy.get('#diary').should('contain.text', 'The campaign so far')
            .and('contain.text', 'Drew City Event #12, chose A');
        cy.get('[data-test=diary-line] [aria-haspopup]').first().click();
        cy.get('#diary [data-test=diary-line] button.complete').should('have.text', '1');

        // When the campaign travels through its share link into a new browser
        cy.window().then(win => {
            const diary = Object.entries(win.app.campaignData).filter(([key, value]) => key.startsWith('diary-') && value);
            expect(diary.map(([, entry]) => entry.changes.map(change => change.t))).to.deep.equal([['prosperity'], ['scenario', 'achievement'], ['event']]);
            cy.visit('/tracker/#/settings');
            cy.get('input[name="backup-link"]').invoke('val').then(link => {
                cy.clearLocalStorage();
                utilities.visitShared(link.replace(/^.*#/, '/tracker/#'));

                // Then the diary comes along
                cy.window().then(shared => {
                    const imported = Object.values(shared.app.campaignData).filter(entry => entry?.changes?.length);
                    expect(imported.map(entry => entry.changes.map(change => change.t))).to.deep.equal([['prosperity'], ['scenario', 'achievement'], ['event']]);
                    expect(shared.app.campaignData['diary-baseline-gh'].baseline).to.equal(true);
                    expect(imported.filter(entry => entry.split).map(entry => entry.changes[0].t)).to.deep.equal(['prosperity']);
                });
            });
        });
    });

    it('It splits a scenario out of the baseline, moves a line to it and puts the lines back when it is deleted', () => {
        // Given a campaign from before the diary with scenarios 1 (its treasure and achievement) and 2 completed and prosperity gained
        cy.visit('/tracker');
        cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({
            'scenario-gh-1': {state: 'complete', treasures: [7]},
            'achievement-PFS': {awarded: true},
            'scenario-gh-2': {state: 'complete'},
            sheet: {prosperityIndex: 3},
        })));
        cy.visit('/tracker/#/diary');
        cy.reload();

        // When the baseline is opened for editing and scenario 1 gets its own chapter on 1 September
        cy.get('[data-test=diary-line] [aria-haspopup]').first().click();
        cy.contains('#diary .chapter h2', 'The campaign so far').closest('.chapter').find('[data-test=diary-chapter-edit]').click();
        cy.get('[data-test=diary-edit-lines] li').should('have.length', 6);
        cy.get('[data-test=diary-edit-lines] a, [data-test=diary-edit-lines] button.complete').should('not.exist');
        cy.contains('[data-test=diary-edit-lines] li', 'Looted treasure 7').find('[data-test=diary-move]').should('not.exist');
        cy.contains('[data-test=diary-edit-lines] li', 'Looted treasure 7').find('[data-test=diary-where]').should('have.text', ' in #1 Black Barrow');
        cy.contains('[data-test=diary-edit-lines] li', 'Gained First Steps').find('[data-test=diary-where]').should('have.text', ' in #1 Black Barrow');
        cy.get('[data-test=diary-edit] [data-test=diary-delete]').should('not.exist');
        // The baseline has no note of its own
        cy.get('[data-test=diary-edit] textarea').should('not.exist');
        // A day in the future is refused
        cy.contains('[data-test=diary-edit-lines] li', 'Black Barrow').find('[data-test=diary-split] input').type('2099-09-01');
        cy.contains('[data-test=diary-edit-lines] li', 'Black Barrow').find('[data-test=diary-split-button]').click();
        cy.get('[data-test=diary-edit-lines] li').should('have.length', 6);
        cy.contains('[data-test=diary-edit-lines] li', 'Black Barrow').find('[data-test=diary-split] input').clear().type('2026-09-01');
        cy.contains('[data-test=diary-edit-lines] li', 'Black Barrow').find('[data-test=diary-split-button]').click();

        // Then its completion, treasure and achievement are in that chapter and no longer in the baseline
        cy.get('#diary .chapter h2').first().should('contain.text', 'The campaign so far');
        cy.get('.toast').should('contain.text', '#1 Black Barrow got its own chapter on ' + new Date(2026, 8, 1).toLocaleDateString());
        cy.get('[data-test=diary-edit-lines] li').should('have.length', 3);
        cy.contains('#diary .chapter h2', '#1 Black Barrow').closest('.chapter').within(() => {
            cy.get('h2').should('contain.text', new Date(2026, 8, 1).toLocaleDateString());
            cy.get('[data-test=diary-line]').should('contain.text', 'Looted treasure 7')
                .and('contain.text', 'Gained First Steps');
        });
        cy.window().then(win => expect(win.app.campaignData['diary-baseline-gh'].changes.map(change => change.t + ' ' + change.s)).to.have.members([
            'scenario 2', 'achievement GCRM', 'prosperity ',
        ]));

        // When, in the still open baseline, the prosperity line is moved to scenario 1's chapter
        cy.contains('[data-test=diary-edit-lines] li', 'Prosperity').find('[data-test=diary-move] select')
            .select('#1 Black Barrow (' + new Date(2026, 8, 1).toLocaleDateString() + ')');

        // Then it is in that chapter
        cy.contains('#diary .chapter h2', '#1 Black Barrow').closest('.chapter').should('contain.text', 'Prosperity checkmarks: 1');

        // When prosperity is gained today, then its line is today's, not merged into the back-dated chapter
        cy.window().then(win => {
            win.app.diary.mark({t: 'prosperity', s: '', f: 1, v: 2});
            win.app.diary.flush();
            const today = Object.values(win.app.campaignData).filter(entry => entry?.changes?.some(change => change.t === 'prosperity' && change.v === 2));
            expect(today.map(entry => entry.split)).to.deep.equal([undefined]);
        });

        // When scenario 1's chapter gets a note and is deleted (First Steps only comes from scenario 1, and the baseline is the only other place for prosperity: neither offers a move)
        cy.contains('#diary .chapter h2', '#1 Black Barrow').closest('.chapter').find('[data-test=diary-chapter-edit]').click();
        cy.contains('[data-test=diary-edit]', 'Completed #1 Black Barrow').find('textarea').type('Lost two characters');
        cy.get('[data-test=diary-save]').click();
        cy.contains('#diary .chapter h2', '#1 Black Barrow').closest('.chapter').find('[data-test=diary-chapter-edit]').click();
        cy.contains('[data-test=diary-edit-lines] li', 'First Steps').find('[data-test=diary-move]').should('not.exist');
        cy.contains('[data-test=diary-edit-lines] li', 'Prosperity').find('[data-test=diary-move]').should('not.exist');
        cy.contains('[data-test=diary-edit]', 'Completed #1 Black Barrow').find('[data-test=diary-delete]').click();
        cy.get('.mdc-dialog--open').should('contain.text', 'Delete chapter #1 Black Barrow?')
            .and('contain.text', 'Its 4 lines go back to “The campaign so far”.');
        cy.get('.mdc-dialog--open [data-mdc-dialog-action=yes]').click();

        // Then its lines are back in the baseline, its note on its scenario's completion
        cy.contains('#diary .chapter h2', '#1 Black Barrow').should('not.exist');
        cy.window().then(win => {
            const baseline = win.app.campaignData['diary-baseline-gh'];
            expect(baseline.changes.map(change => change.t + ' ' + change.s)).to.have.members([
                'scenario 1', 'scenario 2', 'treasure 1|7', 'achievement PFS', 'achievement GCRM', 'prosperity ',
            ]);
            expect(baseline).not.to.have.property('note');
            expect(baseline.changes.find(change => change.t === 'scenario' && change.s === '1')).to.deep.equal({t: 'scenario', s: '1', f: 'hidden', v: 'complete', note: 'Lost two characters'});
        });

        // When scenario 1 gets its own chapter again, on 1 October
        cy.contains('#diary .chapter h2', 'The campaign so far').closest('.chapter').find('[data-test=diary-chapter-edit]').click();
        cy.contains('[data-test=diary-edit-lines] li', 'Completed #1 Black Barrow').find('[data-test=diary-split] input').type('2026-10-01');
        cy.contains('[data-test=diary-edit-lines] li', 'Completed #1 Black Barrow').find('[data-test=diary-split-button]').click();

        // Then its note is back on its chapter, and no longer on the completion line
        cy.contains('#diary .chapter h2', '#1 Black Barrow').closest('.chapter').find('[data-test=diary-note]').should('have.text', 'Lost two characters');
        cy.window().then(win => {
            const chapter = Object.values(win.app.campaignData).find(entry => entry?.split && entry.changes.some(change => change.t === 'scenario' && change.s === '1'));
            expect(chapter.note).to.equal('Lost two characters');
            expect(chapter.changes.find(change => change.t === 'scenario' && change.s === '1')).to.deep.equal({t: 'scenario', s: '1', f: 'hidden', v: 'complete'});
        });

        // When scenario 2 gets its own chapter too, and with more typed in scenario 1's chapter, scenario 2's is opened instead
        cy.contains('[data-test=diary-edit-lines] li', 'Completed #2').find('[data-test=diary-split] input').type('2026-08-01');
        cy.contains('[data-test=diary-edit-lines] li', 'Completed #2').find('[data-test=diary-split-button]').click();
        cy.contains('#diary .chapter h2', '#1 Black Barrow').closest('.chapter').find('[data-test=diary-chapter-edit]').click();
        cy.contains('[data-test=diary-edit]', 'Completed #1 Black Barrow').find('textarea').type(' at the second door');
        cy.contains('#diary .chapter h2', '#2 ').closest('.chapter').find('[data-test=diary-chapter-edit]').click();

        // Then scenario 1's note is saved, not lost
        cy.window().then(win => {
            const chapter = Object.values(win.app.campaignData).find(entry => entry?.split && entry.changes.some(change => change.t === 'scenario' && change.s === '1'));
            expect(chapter.note).to.equal('Lost two characters at the second door');
        });
    });

    it('It logs a Frosthaven starting building from the level it starts at', () => {
        // Given a Frosthaven campaign
        cy.visit('/tracker');
        utilities.switchGame('fh');

        // When the Craftsman, built at level 1 from the start, is upgraded
        cy.window().then(win => {
            win.app.buildings.first(building => String(building.id) === '34').level = 2;
            win.app.diary.flush();

            // Then the diary says 1 → 2
            const changes = Object.values(win.app.campaignData).flatMap(entry => entry?.changes || []).filter(change => change.t === 'building');
            expect(changes).to.deep.equal([{t: 'building', s: '34', f: 1, v: 2}]);
        });
    });

    it('It keeps the baseline when its last line goes', () => {
        // Given a baseline holding only a drawn event
        cy.visit('/tracker');
        cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({
            'diary-baseline-gh': {game: 'gh', date: 1, created: 1, updated: 1, baseline: true, changes: [{t: 'event', s: 'C-12', v: 'A', d: '2026-10-01'}]},
        })));
        cy.reload();

        // When that draw is forgotten
        cy.window().then(win => {
            win.app.diary.mark({t: 'event-forgotten', s: 'C-12', d: '2026-10-01'});
            win.app.diary.flush();

            // Then the baseline stays, empty, for split chapters to return to
            expect(win.app.campaignData['diary-baseline-gh']).to.include({baseline: true});

            // When the baseline itself is removed
            win.app.diary.remove(win.app.diary.baseline('gh'));

            // Then it stays
            expect(win.app.campaignData['diary-baseline-gh']).to.include({baseline: true});
        });
    });

    it('It takes what a scenario gave along when its chapter moves to another day', () => {
        // Given scenario 1 completed on 2 September, and its treasure and achievement noted an hour later beside prosperity
        const completed = new Date(2026, 8, 2, 20).getTime();
        const later = completed + 60 * 60 * 1000;
        cy.visit('/tracker');
        cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({
            'scenario-gh-1': {state: 'complete', treasures: [7]},
            'achievement-PFS': {awarded: true},
            'diary-baseline-gh': {id: 'baseline-gh', game: 'gh', date: 0, created: 0, updated: 0, baseline: true, changes: []},
            'diary-completed': {id: 'completed', game: 'gh', date: completed, created: completed, updated: completed,
                changes: [{t: 'scenario', s: '1', f: 'incomplete', v: 'complete'}]},
            'diary-later': {id: 'later', game: 'gh', date: later, created: later, updated: later, changes: [
                {t: 'treasure', s: '1|7', f: false, v: true}, {t: 'achievement', s: 'PFS', f: false, v: true}, {t: 'prosperity', s: '', f: 1, v: 2},
            ]},
        })));
        cy.visit('/tracker/#/diary');
        cy.reload();
        // The later part is on the chapter's day: it only shows its time
        cy.get('[data-test=diary-time]').eq(1).should('have.text', new Date(later).toLocaleString(undefined, {hour: '2-digit', minute: '2-digit'}));

        // When its chapter moves to 1 September
        cy.contains('#diary .chapter h2', '#1 Black Barrow').closest('.chapter').find('[data-test=diary-chapter-edit]').click();
        // Both parts of the chapter open, with one Save for them
        cy.get('[data-test=diary-edit]').should('have.length', 2);
        cy.get('[data-test=diary-save]').should('have.length', 1);
        cy.get('[data-test=diary-edit] input[type=date]').first().type('2026-09-01');
        cy.get('[data-test=diary-save]').click();

        // Then the treasure and achievement moved along, and prosperity stayed on its own day
        cy.window().then(win => {
            expect(win.app.campaignData['diary-completed'].date).to.equal(new Date(2026, 8, 1, 20).getTime());
            expect(win.app.campaignData['diary-completed'].changes.map(change => change.t + ' ' + change.s)).to.deep.equal(['scenario 1', 'treasure 1|7', 'achievement PFS']);
            expect(win.app.campaignData['diary-later'].changes.map(change => change.t + ' ' + change.s)).to.deep.equal(['prosperity ']);
        });
    });

    it('It tells the found chest in the Forgotten Circles 107 summary once treasure 90 is looted', () => {
        // Given Forgotten Circles scenario 107 completed without treasure 90
        cy.visit('/tracker');
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({
            ...JSON.parse(win.localStorage.getItem('local') || '{}'),
            'scenario-fc-96': {state: 'complete'},
            'scenario-fc-97': {state: 'complete'},
            'scenario-fc-100': {state: 'complete', promptChoice: 2, choice: '106,107'},
            'scenario-fc-107': {state: 'complete'},
        })));
        cy.visit('/tracker/#/summaries');
        cy.reload();
        const arc = () => cy.contains('#summaries .arc', 'another Bastian');
        arc().should('contain.text', 'You slain more vermlings').and('not.contain.text', 'You found a well-hidden chest');

        // When the treasure is looted
        cy.window().then(win => win.app.scenarioRepository.unlockTreasure(win.app.scenarios.firstWhere('id', 107), 90));
        cy.reload();

        // Then the summary tells of the chest instead
        arc().should('contain.text', 'You found a well-hidden chest').and('not.contain.text', 'You slain more vermlings');
    });
});
