import utilities from "../utilities";

describe('Scenario list', () => {

    it('It filters on incomplete scenarios', () => {
        cy.visit('/tracker?states=1_c');
        cy.visit('/tracker/#/scenarios');

        cy.get('#scenarios').within(() => {
            cy.contains('#1 Black Barrow').should('be.visible');
        });

        cy.get('button').contains('filter_list').click();
        cy.get('span').contains('incomplete').click();
        utilities.closeModel();

        cy.get('#scenarios').within(() => {
            cy.contains('#1 Black Barrow').should('not.exist');
        });

        utilities.assertTableCount('scenarios', 7);
    });

    it('It filters on mist treasures', () => {
        cy.visit('/tracker?states=1_c');
        cy.visit('/tracker/#/scenarios');

        cy.get('#scenarios').within(() => {
            cy.contains('#1 Black Barrow').should('be.visible');
        });

        cy.get('button').contains('filter_list').click();
        cy.get('span').contains('Missed Treasures').click();
        utilities.closeModel();

        utilities.assertTableCount('scenarios', 1);
    });

    it('It filters on regions', () => {
        cy.visit('/tracker?states=1_c-2_c');
        cy.visit('/tracker/#/scenarios');

        cy.get('#scenarios').within(() => {
            cy.contains('#1 Black Barrow').should('be.visible');
        });

        cy.get('button').contains('filter_list').click();
        cy.get('span').contains('Crypt').click();
        utilities.closeModel();

        cy.get('#scenarios').within(() => {
            cy.contains('#1 ').should('not.exist');
            cy.contains('#2 ').should('not.exist');
            cy.contains('#3 ').should('not.exist');
        });

        cy.get('#scenarios').within(() => {
            cy.contains('#4').should('be.visible');
        });
    });

    it('It filters on monsters', () => {
        cy.visit('/tracker?states=1_c-2_c');
        cy.visit('/tracker/#/scenarios');

        cy.get('button').contains('filter_list').click();
        cy.get('input[name="monster-filter"]').type('bandit gu');
        cy.get('li').contains('Bandit Guard').find('img.monster-icon')
            .should('have.attr', 'src').and('contain', '/img/monsters/gh/thumbs/bandit-guard.');
        cy.get('li').contains('Bandit Guard').click();

        // The results stay open to pick another monster
        cy.get('.dropdown .dropdown li').should('contain', 'Bandit Guard');

        // Clicking a chosen monster again removes it from the filter
        cy.get('.dropdown .dropdown li').contains('Bandit Guard').click();
        utilities.assertTableCount('scenarios', 113);
        cy.get('.dropdown .dropdown li').contains('Bandit Guard').click();
        utilities.assertTableCount('scenarios', 2);

        // Clicking elsewhere in the filter menu closes the results, not the menu
        cy.get('.dropdown li[role="separator"]').first().click();
        cy.get('.dropdown .dropdown').should('not.exist');
        cy.get('input[name="monster-filter"]').should('be.visible');

        // Starting class solo scenarios are visible too
        utilities.assertTableCount('scenarios', 2);
        cy.get('#scenarios').contains('#1 Black Barrow').should('be.visible');
        cy.get('#scenarios').contains('Return to the Black Barrow').should('be.visible');

        cy.get('input[name="monster-filter"]').clear().type('inox gu');
        cy.get('li').contains('Inox Guard').click();

        utilities.assertTableCount('scenarios', 3);
        cy.get('#scenarios').contains('#3 Inox Encampment').should('be.visible');
        cy.get('#scenarios').contains('#2 ').should('not.exist');

        cy.get('span').contains('Clear filter').click();

        utilities.assertTableCount('scenarios', 113);
    });

    it('It opens a scenario with a 2x sticker in the list and shows its monsters', () => {
        cy.visit('/tracker/#/scenarios');

        utilities.assertTableCount('scenarios', 113);
        cy.get('#scenarios img[src$="/img/scenarios/gh/1@2x.webp"]').should('exist');

        cy.get('td').contains('#1 Black Barrow').click({ scrollBehavior: 'center' });
        cy.get('label').contains('Incomplete');
        cy.get('label').contains('Complete');
        cy.get('#scenario-monsters').should('contain', 'Monsters (3)');
        cy.get('#scenario-monsters li').should('not.exist');

        cy.get('#scenario-monsters button').contains('Monsters').click();
        cy.get('#scenario-monsters li').should('have.length', 3)
            .and('contain', 'Bandit Archer').and('contain', 'Bandit Guard').and('contain', 'Living Bones');
        cy.get('#scenario-monsters img.monster-icon').should('have.length', 3).each(img => {
            expect(img.attr('src')).to.contain('/img/monsters/gh/thumbs/');
            expect(img[0].naturalWidth).to.be.greaterThan(0);
        });

        cy.get('#scenario-monsters button').contains('Bandit Guard').click();
        cy.get('#monster-image img').should('be.visible')
            .and('have.attr', 'alt', 'Bandit Guard')
            .and('have.attr', 'src').and('contain', '/img/monsters/gh/bandit-guard.');
        cy.get('#monster-image img').should(img => expect(img[0].naturalWidth).to.be.greaterThan(0));
    });

    it('It shows the base monster image for Jaws of the Lion variants', () => {
        cy.visit('/tracker/#/scenarios');
        utilities.switchGame('jotl');
        cy.visit('/tracker/#/scenarios');

        cy.get('td').contains('#1 Roadside Ambush').click({ scrollBehavior: 'center' });
        cy.get('#scenario-monsters button').contains('Monsters').click();

        cy.get('#scenario-monsters li').should('have.length', 1).and('contain', 'Common Vermling Raider');
        cy.get('#scenario-monsters li img.monster-icon')
            .should('have.attr', 'src').and('contain', '/img/monsters/jotl/thumbs/vermling-raider.');
    });

    it('Only show scenarios from selected game', () => {
        cy.visit('/tracker/#/scenarios');

        utilities.assertTableCount('scenarios', 113);

        utilities.switchGame('fc');
        cy.visit('/tracker/#/scenarios');

        utilities.assertTableCount('scenarios', 22);

        utilities.switchGame('jotl');
        cy.visit('/tracker/#/scenarios');

        utilities.assertTableCount('scenarios', 25);
    });

    it('It filters solo scenarios', () => {
        cy.visit('/tracker/#/scenarios');

        cy.get('button').contains('filter_list').click();
        cy.get('span').contains('Solo').click();
        utilities.closeModel();

        cy.get('#scenarios').contains('#1 ').should('not.exist');

        cy.get('#scenarios').contains('Return to the Black Barrow').should('be.visible');
    });

    it('It persists the random item treasure checkbox across a reload', () => {
        utilities.enableGame('fh');
        utilities.switchGame('fh');

        // Scenario #2 isn't visible until #1 is complete.
        cy.visit('/tracker?states=1_c');
        cy.visit('/tracker/#/scenarios');
        cy.get('td').contains('Algox Scouting').click({ scrollBehavior: 'center' });
        cy.get('#random-item-treasure-2').check();
        utilities.closeModel();
        cy.reload();

        cy.get('td').contains('Algox Scouting').click({ scrollBehavior: 'center' });
        cy.get('#random-item-treasure-2').should('be.checked');

        cy.get('#random-item-treasure-2').uncheck();
        utilities.closeModel();
        cy.reload();

        cy.get('td').contains('Algox Scouting').click({ scrollBehavior: 'center' });
        cy.get('#random-item-treasure-2').should('not.be.checked');

        // Saving the scenario again must keep the unchecked state stored as false, not drop it.
        cy.get('#scenario-content label').contains('Complete').click();
        utilities.store().then((store) => {
            const scenario = JSON.parse(store.getItem('local'))['scenario-fh-2'];
            expect(scenario.state).eq('complete');
            expect(scenario.random_item_treasure).eq(false);
        });
    });

    it('It sorts on the name column by scenario number', () => {
        // Given
        cy.visit('/tracker/#/scenarios');
        const first = () => cy.get('#scenarios tbody tr').first();
        first().should('contain.text', '#1 Black Barrow');
        // The first mouse move refreshes the scenarios, which resets the sorting
        cy.get('body').trigger('mousemove');

        // When the name column is clicked, and clicked again
        cy.get('#scenarios th').contains('Name').click({scrollBehavior: false});
        cy.get('#scenarios th').contains('Name').should('contain.text', 'expand_less');
        first().should('contain.text', '#1 Black Barrow');
        cy.get('#scenarios th').contains('Name').click({scrollBehavior: false});

        // Then the highest number comes first, also past the 10
        cy.get('#scenarios th').contains('Name').should('contain.text', 'expand_more');
        cy.get('#scenarios tbody tr').should($rows => {
            const numbers = [...$rows].map(row => row.textContent.match(/#(\d+)/)).filter(Boolean).map(match => Number(match[1]));
            expect(numbers.length).to.be.greaterThan(90);
            expect(numbers).to.deep.equal([...numbers].sort((a, b) => b - a));
        });
    });
});
