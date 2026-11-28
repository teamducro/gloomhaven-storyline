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

});
