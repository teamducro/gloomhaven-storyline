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

    it('It keeps a diary of what a completion caused, forgets an undone one and holds notes', () => {
        // Given a new campaign
        cy.visit('/tracker');

        // When scenario 1 is completed, scenario 2 is completed and undone, and a note is added
        utilities.completeScenario(1);
        utilities.completeScenario(2);
        utilities.incompleteScenario(2);
        cy.visit('/tracker/#/summaries');
        cy.contains('nav a', 'Diary').click();
        cy.get('[data-test=diary-add-note] textarea').type('Black Barrow cleared on the second try');
        cy.get('[data-test=diary-add-note] button[type=submit]').click();

        // Then scenario 1 starts a chapter with what it caused, the undone completion is gone and the note follows
        cy.get('#diary .chapter').should('have.length', 1).first().within(() => {
            cy.get('h2').should('contain.text', 'Scenario #1 Black Barrow');
            cy.get('[data-test=diary-line]').should('have.length', 2);
            cy.get('[data-test=diary-line]').first()
                .should('contain.text', 'Completed #1 Black Barrow')
                .and('contain.text', 'Gained First Steps')
                .and('contain.text', 'Unlocked #2 Barrow Lair');
            cy.get('[data-test=diary-text]').should('have.text', 'Black Barrow cleared on the second try');
        });
        cy.get('#diary').should('not.contain.text', 'Completed #2');

        // When notes are hidden in the filter
        cy.get('[data-test=diary-filter]').click();
        cy.get('[data-test=diary-filter-notes]').click();

        // Then the note is hidden, the filter shows it's on, and it stays hidden on this device
        cy.get('[data-test=diary-text]').should('not.exist');
        cy.get('[data-test=diary-filter]').should('have.class', 'text-primary');
        utilities.store().then(store => expect(JSON.parse(store.getItem('diaryHidden'))).to.deep.equal(['notes']));
    });

    it('It starts an older campaign with a baseline and keeps the diary in a share link', () => {
        // Given a campaign from before the diary, with a completed scenario and a drawn event
        cy.visit('/tracker');
        cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({
            'scenario-gh-1': {state: 'complete'},
            sheet: {eventHistory: [{card: 'C-12', choice: 'A', removed: false, date: '2026-10-01T19:30:00.000Z'}]},
        })));

        // When it is opened
        cy.visit('/tracker/#/summaries');
        cy.reload();
        cy.contains('nav a', 'Diary').click();

        // Then everything so far is one baseline entry and the draw keeps its date
        cy.get('#diary').should('contain.text', 'The campaign so far')
            .and('contain.text', 'Drew City Event #12, chose A');
        cy.get('[data-test=diary-line] [aria-haspopup]').first().click();
        cy.get('#diary').should('contain.text', 'Completed #1 Black Barrow');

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
});
