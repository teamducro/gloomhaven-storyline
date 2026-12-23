import utilities from "../utilities";

describe('Party FH', () => {

    describe('in read only mode', () => {
        beforeEach(() => {
            utilities.enableGame('fh');
            utilities.switchGame('fh');
        });

        it('It cant change buildings', () => {
            cy.visit('/tracker/#/buildings');
            // Wreck one building first so its (icon-only) Repair button is checked as well.
            cy.contains('button', 'Wreck').click();

            utilities.setReadOnly().then(() => {
                cy.contains('h2', 'Buildings').parent()
                    .find('.mdc-button')
                    .filter((index, button) => !button.closest('.mdc-dialog'))
                    .should('have.length.greaterThan', 0)
                    .each(($button) => expect($button).to.be.disabled);
            });
        });

        it('It cant remove a wall by clicking its badge', () => {
            cy.visit('/tracker/#/buildings');
            cy.window().then((win) => {
                win.app.overlays.firstWhere('_name', 'Wall').present = true;
            });
            cy.get('#overlay-badges .bedge').should('have.length', 1);

            utilities.setReadOnly().then(() => {
                cy.get('#overlay-badges .bedge').click();
                cy.get('#overlay-badges .bedge').should('have.length', 1);
            });
        });

        it('It cant unlock alchemy potions', () => {
            cy.visit('/tracker/#/party');

            utilities.setReadOnly().then(() => {
                cy.get('a.cursor-pointer.outline-gray').first().click();
                cy.get('.mdc-dialog--open').contains('button', 'Confirm').should('be.disabled');
            });
        });

        it('It cant remove calendar sections', () => {
            cy.visit('/tracker/#/party');
            cy.get('.md\\:grid-cols-20 > div').first().click();
            cy.get('.mdc-dialog--open').contains('button', 'Add').click();

            // The week can't be opened in read only mode, so switch while it's open.
            utilities.setReadOnly().then(() => {
                cy.get('.mdc-dialog--open ul button').first().should('be.disabled');
            });
        });
    });

    it('It syncs once per class unlock', () => {
        utilities.enableGame('fh');
        utilities.switchGame('fh');
        cy.visit('/tracker/#/party');
        cy.window().then((win) => cy.spy(win.app.storySyncer.constructor.prototype, 'store').as('sync'));

        cy.get('#character-IF').check({force: true});

        cy.get('@sync').should('have.been.calledOnce');
        cy.window().its('app.campaignData.campaign-fh.characterUnlocks.IF').should('eq', true);
    });

    it('It shows the Ancient Coins requirement for upgrading the Tavern to level 3', () => {
        utilities.enableGame('fh');
        utilities.switchGame('fh');

        cy.visit('/tracker/#/party');
        cy.window().then((win) => {
            const tavern = win.app.buildings.firstWhere('id', 74);
            tavern.state = 'built';
            tavern.level = 1;
        });
        cy.visit('/tracker/#/buildings');
        cy.contains('Requires 3 Ancient Coins (Item 245)').should('not.exist');

        cy.window().then((win) => {
            win.app.buildings.firstWhere('id', 74).level = 2;
        });
        cy.visit('/tracker/#/buildings');
        cy.contains('Requires 3 Ancient Coins (Item 245)');
    });

    describe('Temple of the Great Oak', () => {
        const temple = () => cy.get('img[src^="/img/buildings/fh/42-level-"]');
        const storeCampaign = (changes) => {
            cy.visit('/tracker/#/party');
            cy.window().then((win) => {
                const campaignData = JSON.parse(win.localStorage.getItem('local'));
                win.localStorage.setItem('local', JSON.stringify({...campaignData, ...changes}));
            });
            cy.reload();
        };

        beforeEach(() => {
            utilities.enableGame('fh');
            utilities.switchGame('fh');
        });

        it('It switches to its alternate level 3 sticker while The Frosthaven Seal is completed', () => {
            const markFrosthavenSeal = (label) => {
                cy.visit('/tracker/#/scenarios');
                cy.get('td').contains('#64 The Frosthaven Seal').click({scrollBehavior: 'center'});
                cy.get('#scenario-content label').contains(label).click();
                utilities.closeModel();
                cy.visit('/tracker/#/buildings');
            };

            // Given
            cy.visit('/tracker?states=61_c-62_c-63_c');
            storeCampaign({'building-fh-42': {state: 'built', level: 3}});

            // When
            markFrosthavenSeal('Complete');

            // Then
            temple().should('have.attr', 'src', '/img/buildings/fh/42-level-3-alternate.png');
            temple().parents('.grid').first().find('button .grid-cols-4').should('not.exist');

            // When
            markFrosthavenSeal('Incomplete');

            // Then
            temple().should('have.attr', 'src', '/img/buildings/fh/42-level-3.png');
        });

        [
            {stored: 4, sealCompleted: true, level: 3, sticker: '42-level-3-alternate'},
            {stored: 4, sealCompleted: false, level: 3, sticker: '42-level-3'},
            {stored: 3, sealCompleted: true, level: 3, sticker: '42-level-3-alternate'},
            {stored: 2, sealCompleted: true, level: 2, sticker: '42-level-2'},
            {stored: 1, sealCompleted: true, level: 1, sticker: '42-level-1'},
        ].forEach(({stored, sealCompleted, level, sticker}) => {
            it(`It shows a stored level ${stored} Temple ${sealCompleted ? 'after' : 'before'} The Frosthaven Seal as level ${level} with sticker ${sticker}`, () => {
                // Given
                const sealChain = sealCompleted ? [61, 62, 63, 64] : [61, 62, 63];
                storeCampaign({
                    ...Object.fromEntries(sealChain.map(id => [`scenario-fh-${id}`, {state: 'complete'}])),
                    'building-fh-42': {state: 'built', level: stored},
                });

                // When
                cy.visit('/tracker/#/buildings');

                // Then
                temple().should('have.attr', 'src', `/img/buildings/fh/${sticker}.png`);
                temple().parent().contains(`42 Temple of the Great Oak Lvl. ${level}`);
                // The Upgrade button holds its resource costs
                temple().parents('.grid').first().find('button .grid-cols-4').should(level === 3 ? 'not.exist' : 'exist');
                temple().click();
                cy.get(`.mdc-dialog--open img[src*="/img/buildings/fh/42-level-${level}-front."]`);

                // When
                cy.visit('/tracker/#/map');

                // Then: an open Frosthaven Seal covers the Temple
                if (sealCompleted) {
                    cy.get(`#b42[src*="/img/buildings/fh/${sticker}."]`);
                } else {
                    cy.get('#s64');
                    cy.get('#b42').should('not.exist');
                }
            });
        });
    });

    it('It shows the campaign sheet with four soldiers, and uses the same season for a calendar week in the grid and in the week modal', () => {
        // Given a new Frosthaven campaign
        utilities.enableGame('fh');
        utilities.switchGame('fh');

        cy.visit('/tracker/#/party');

        // Then the campaign sheet is shown with four soldiers
        cy.contains('Campaign sheet');
        cy.contains('Morale');
        cy.contains('Defense');
        cy.contains('Town Guard Perks');
        cy.contains('Prosperity');
        cy.contains('Scenario level');
        cy.contains('Summer Outpost Event Decks');
        cy.contains('Summer Road Event Decks');
        cy.contains('notes');
        cy.get('#s-4').should('be.checked');
        cy.get('#s-5').should('not.be.checked');

        // When / Then a week opens in the modal with the grid's season
        cy.get('.md\\:grid-cols-20 > div').eq(9).should('have.class', 'bg-orange-1000').click();
        cy.get('.mdc-dialog--open').contains('Week 10 Summer');
        utilities.closeModel();

        cy.get('.md\\:grid-cols-20 > div').eq(10).should('have.class', 'bg-blue-1000').click();
        cy.get('.mdc-dialog--open').contains('Week 11 Winter');
    });

    it('It opens the buildings from the tabs, with the names and build costs', () => {
        // Given the Frosthaven party page
        utilities.enableGame('fh');
        utilities.switchGame('fh');
        cy.visit('/tracker/#/party');

        // When
        cy.contains('nav[aria-label=Tabs] a', 'Buildings').click();

        // Then the overlays are named
        cy.location('hash').should('eq', '#/buildings');
        cy.get('#app').should('contain.text', 'Climbing Gear').and('not.contain.text', 'overlays.fh');

        // And the first building to build shows each cost under the icon its resource has above the counters
        cy.get('button .grid-cols-5').first().should(($costs) => {
            const headings = [...$costs[0].ownerDocument.querySelectorAll('h2')];
            const icons = ['Prosperity', 'Lumber', 'Metal', 'Hide', 'Gold']
                .map(label => headings.find(heading => heading.innerText.trim() === label).querySelector('svg').outerHTML);
            expect([...$costs[0].querySelectorAll('svg')].map(svg => svg.outerHTML)).to.deep.equal(icons);
            expect([...$costs.children('div')].map(cost => cost.innerText)).to.deep.equal(['1', '4', '2', '1', '10']);
        });
    });
});
