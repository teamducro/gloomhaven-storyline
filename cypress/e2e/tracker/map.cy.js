import utilities from "../utilities";

describe('Map', () => {

    it('It loads the map with a 2x Gloomhaven sticker at the same layout size and opens its scenario', () => {
        // Given
        cy.visit('/tracker/#/map');

        // Then
        cy.get('#map #s1').should('have.attr', 'src').and('match', /\/img\/scenarios\/gh\/1@2x\.webp$/);
        // The 1x sticker was 133px wide
        cy.get('#map #s1').should('have.prop', 'naturalWidth', 266).and('have.attr', 'width', '133');
        cy.get('#map #s1').should('have.length', 1);

        // When the sticker is clicked, its scenario opens
        cy.get('#s1').click();
        cy.get('#scenario-title').should('have.length', 1);
    });

    it('It renders the 2x Frosthaven sticker at the same layout size', () => {
        utilities.enableGame('fh');
        utilities.switchGame('fh');
        cy.visit('/tracker/#/map');

        cy.get('#map #s1').should('have.attr', 'src').and('match', /\/img\/scenarios\/fh\/1@2x\.webp$/);
        // The 1x sticker was 258px wide
        cy.get('#map #s1').should('have.prop', 'naturalWidth', 516).and('have.attr', 'width', '258');
    });

    it('It switches from Gloomhaven to Jaws of the Lion with a blocked coupled scenario', () => {
        // Given scenario 35 is complete, so its coupled scenario 36 is blocked and shares its sticker
        utilities.enableGame('jotl');
        cy.visit('/tracker?states=1_c-2_c-4_c-5_c-10_c-22_c-35_c');
        cy.visit('/tracker/#/map');
        cy.window().its('app.scenarios').invoke('firstWhere', 'id', 36).its('state').should('eq', 'blocked');
        cy.window().then((win) => cy.spy(win.console, 'error').as('consoleError'));

        // When switching to Jaws of the Lion, whose scenarios have no 36 (without the reload of utilities.switchGame)
        cy.get('button').contains('menu').click();
        cy.get('.game-switch .mdc-select__anchor').click();
        cy.get('.jotl').click();

        // Then the Jaws of the Lion map shows without errors
        cy.window().its('app.game').should('eq', 'jotl');
        cy.get('#map #s1').should('have.length', 1);
        cy.get('@consoleError').should('not.have.been.called');
    });

    it('It shows a Jaws of the Lion scenario with two map locations when neither scenario leading to it is complete', () => {
        // Given scenario 9 (map location after 7 or 8) is unlocked by hand, with 7 and 8 still incomplete
        utilities.enableGame('jotl');
        utilities.switchGame('jotl');
        cy.visit('/tracker/#/story');
        cy.window().then((win) => {
            win.app.scenarios.firstWhere('id', 9).state = 'incomplete';
            cy.spy(win.console, 'error').as('consoleError');
        });

        // When
        cy.visit('/tracker/#/map');

        // Then it sits at its location after scenario 7
        cy.get('#map #s9').should('have.length', 1);
        cy.window().then((win) => {
            const scenario = win.app.scenarios.firstWhere('id', 9);
            expect(scenario.coordinates).to.deep.equal(scenario._coordinates['7']);
        });
        cy.get('@consoleError').should('not.have.been.called');
    });

    it('It switches from Jaws of the Lion to Frosthaven with a scenario with two map locations', () => {
        // Given scenario 7 is complete, so scenario 9 shows at its location after 7
        utilities.enableGame('fh');
        utilities.enableGame('jotl');
        utilities.switchGame('jotl');
        cy.visit('/tracker?states=1_c-2_c-3_c-4_c-5_c-6_c-7_c');
        cy.visit('/tracker/#/map');
        cy.get('#map #s9').should('have.length', 1);
        cy.window().then((win) => cy.spy(win.console, 'error').as('consoleError'));

        // When switching to Frosthaven, whose scenario 7 is not complete (without the reload of utilities.switchGame)
        utilities.switchGame('fh', false);

        // Then the Frosthaven map shows without errors
        cy.get('#map #s1').should('have.length', 1);
        cy.get('@consoleError').should('not.have.been.called');
    });

    it('It keeps the low resolution background when the high resolution one fails to load', () => {
        // Given a high resolution background that fails to load, also as jpg
        cy.wrap(null).then(() => Cypress.automation('remote:debugger:protocol', {command: 'Network.clearBrowserCache'}));
        cy.intercept('GET', '**/background-highres.*', {statusCode: 404}).as('highres');

        // When the map is opened
        cy.visit('/tracker/#/map');
        cy.wait('@highres');
        cy.wait('@highres');
        // An image that fails later, so the app has handled its own failure
        cy.window().then(win => new Cypress.Promise(resolve => {
            const image = new win.Image();
            image.onerror = resolve;
            image.src = '/img/maps/background-highres.png';
        }));

        // Then the low resolution one stays
        cy.get('img[alt="Gloomhaven map background"]').should('have.attr', 'src').and('match', /background-lowres\.webp$/);
    });
});
