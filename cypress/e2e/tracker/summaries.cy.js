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
        cy.get('[data-test=diary-line] button').first().click();
        cy.get('[data-test=diary-edit] textarea').type('Black Barrow cleared on the second try');
        cy.get('[data-test=diary-edit] button[type=submit]').click();

        // Then scenario 1 starts a chapter with what it caused and its note, and the undone completion is gone
        cy.get('#diary .chapter').should('have.length', 1).first().within(() => {
            cy.get('h2').should('contain.text', 'Scenario #1 Black Barrow');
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
    });

    it('It starts an older campaign with a baseline and keeps the diary in a share link', () => {
        // Given a campaign from before the diary, with a completed scenario and a drawn event
        cy.visit('/tracker');
        cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({
            'scenario-gh-1': {state: 'complete'},
            sheet: {eventHistory: [{card: 'C-12', choice: 'A', removed: false, date: '2026-10-01T19:30:00.000Z'}]},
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
            expect(diary.map(([, entry]) => entry.changes.map(change => change.t))).to.deep.equal([['scenario', 'achievement'], ['event']]);
            cy.visit('/tracker/#/settings');
            cy.get('[data-test=backup-link]').invoke('val').then(link => {
                cy.clearLocalStorage();
                utilities.visitShared(link.replace(/^.*#/, '/tracker/#'));

                // Then the diary comes along
                cy.window().then(shared => {
                    const imported = Object.values(shared.app.campaignData).filter(entry => entry?.changes?.length);
                    expect(imported.map(entry => entry.changes.map(change => change.t))).to.deep.equal([['scenario', 'achievement'], ['event']]);
                    expect(shared.app.campaignData['diary-baseline-gh'].baseline).to.equal(true);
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
        cy.get('[data-test=diary-baseline-edit]').click();
        cy.get('[data-test=diary-edit-lines] li').should('have.length', 6);
        cy.get('[data-test=diary-edit-lines] a, [data-test=diary-edit-lines] button.complete').should('not.exist');
        cy.contains('[data-test=diary-edit-lines] li', 'Looted treasure 7').find('[data-test=diary-move]').should('not.exist');
        cy.contains('[data-test=diary-edit-lines] li', 'Black Barrow').find('[data-test=diary-split] input').type('2026-09-01').blur();

        // Then its completion, treasure and achievement are in that chapter and no longer in the baseline
        cy.get('#diary .chapter h2').first().should('contain.text', 'The campaign so far');
        cy.contains('#diary .chapter', 'Scenario #1 Black Barrow').within(() => {
            cy.get('h2').should('contain.text', new Date(2026, 8, 1).toLocaleDateString());
            cy.get('[data-test=diary-line]').should('contain.text', 'Looted treasure 7')
                .and('contain.text', 'Gained First Steps');
        });
        cy.window().then(win => expect(win.app.campaignData['diary-baseline-gh'].changes.map(change => change.t + ' ' + change.s)).to.have.members([
            'scenario 2', 'achievement GCRM', 'prosperity ',
        ]));

        // When the prosperity line is moved to scenario 1's chapter
        cy.contains('#diary .chapter', 'The campaign so far').find('[aria-haspopup]').click();
        cy.get('[data-test=diary-baseline-edit]').click();
        cy.contains('[data-test=diary-edit-lines] li', 'Prosperity').find('[data-test=diary-move] select')
            .select('Scenario #1 Black Barrow (' + new Date(2026, 8, 1).toLocaleDateString() + ')');

        // Then it is in that chapter
        cy.contains('#diary .chapter', 'Scenario #1 Black Barrow').should('contain.text', 'Prosperity checkmarks: 1');

        // When that chapter is deleted (First Steps only comes from scenario 1, and the baseline is the only other place for prosperity: neither offers a move)
        cy.contains('#diary .chapter', 'Scenario #1 Black Barrow').find('[data-test=diary-line] > button').click();
        cy.contains('[data-test=diary-edit-lines] li', 'First Steps').find('[data-test=diary-move]').should('not.exist');
        cy.contains('[data-test=diary-edit-lines] li', 'Prosperity').find('[data-test=diary-move]').should('not.exist');
        cy.get('[data-test=diary-delete]').click();
        cy.get('.mdc-dialog--open [data-mdc-dialog-action=yes]').click();

        // Then its lines are back in the baseline
        cy.get('#diary').should('not.contain.text', 'Scenario #1 Black Barrow');
        cy.window().then(win => expect(win.app.campaignData['diary-baseline-gh'].changes.map(change => change.t + ' ' + change.s)).to.have.members([
            'scenario 1', 'scenario 2', 'treasure 1|7', 'achievement PFS', 'achievement GCRM', 'prosperity ',
        ]));
    });
});
