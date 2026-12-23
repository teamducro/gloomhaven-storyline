import utilities from "../utilities";

describe('Info', () => {

    it('It loads the info page with a github link and a decoded email', () => {
        // Given
        cy.visit('/tracker/#/info');

        // When / Then
        cy.get('#info').within(() => {
            cy.contains('Play Gloomhaven with a storyline tracker');
            cy.get('.mdc-button').first().parent('a').should(($button) => {
                expect($button).attr('href', 'https://github.com/teamducro/gloomhaven-storyline');
            });
        });

        utilities.scrollTo('600');
        cy.get('#info').within(() => {
            cy.get('.link').contains('send me an e-mail')
                .then($link => $link.on('click', e => e.preventDefault()))
                .click()
                .should(($link) => {
                    expect($link).attr('href', 'mailto:support@gloomhaven-storyline.com');
                });
        });
    });

    it('It opens the last page that is picked while the tracker is still loading', () => {
        // Given the info page and the items page load slowly
        const release = {};
        const hold = (page) => cy.intercept(`**/js/${page}-*.js`, () => new Promise(resolve => release[page] = resolve)).as(page);
        cy.wrap(null).then(() => Cypress.automation('remote:debugger:protocol', {command: 'Network.clearBrowserCache'}));
        hold('Info');
        hold('Items');
        cy.visit('/tracker/#/info');
        cy.wrap(release).should('have.property', 'Info');

        // When the items are picked, and the achievements while the items are loading
        cy.window().then(win => win.location.hash = '#/items');
        cy.then(() => release.Info());
        cy.wrap(release).should('have.property', 'Items');
        cy.window().then(win => win.location.hash = '#/achievements');
        cy.then(() => release.Items());

        // Then the achievements open
        cy.window().its('app.$route.path').should('equal', '/achievements');
        cy.location('hash').should('equal', '#/achievements');
    });
});
