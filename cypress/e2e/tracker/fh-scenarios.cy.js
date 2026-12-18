import utilities from "../utilities";

const state = (id) => utilities.scenarios().then((s) => s.firstWhere('id', id).state);
const openIntoTheBlack = () => {
    cy.visit('/tracker/#/scenarios');
    cy.get('td').contains('#102 Into the Black').click({scrollBehavior: 'center'});
};

describe('FH scenarios', () => {
    beforeEach(() => {
        utilities.enableGame('fh');
        utilities.switchGame('fh');
    });

    it('unlocks The Lead Door when treasure #57 is looted in Into the Black', () => {
        cy.visit('/tracker?states=99_c-100_c-101_c-102_c');
        state(103).should('eq', 'hidden');
        openIntoTheBlack();
        cy.get('#treasure-57').click();
        utilities.closeModel();
        state(103).should('eq', 'incomplete');
    });

    it('keeps a completed The Lead Door when treasure #57 is unchecked', () => {
        cy.visit('/tracker?states=99_c-100_c-101_c-102_c-103_c');
        state(103).should('eq', 'complete');
        openIntoTheBlack();
        cy.get('#treasure-57').click();
        cy.get('#treasure-57').click();
        utilities.closeModel();
        state(103).should('eq', 'complete');
    });

    it('unlocks the item of a looted treasure and keeps it when the treasure is unticked', () => {
        // Given The Lurker Problem is complete
        cy.visit('/tracker?states=78_c');
        cy.visit('/tracker/#/scenarios');
        cy.get('td').contains('#78 The Lurker Problem').click({scrollBehavior: 'center'});

        // When treasure 13 is looted
        cy.get('#treasure-13').click();

        // Then the Fishhook is unlocked, and stays unlocked when the treasure is unticked
        cy.window().its('app.campaignData.campaign-fh.itemDesigns').should('deep.include', {207: true});
        cy.get('#treasure-13').click();
        cy.window().its('app.campaignData.campaign-fh.itemDesigns').should('deep.include', {207: true});
    });

    it('unlocks the item of a looted treasure in a language whose text does not name it', () => {
        // Given The Lurker Problem is complete, in a language that describes treasure 13 without the item markup
        cy.visit('/tracker?states=78_c');
        cy.visit('/tracker/#/scenarios');
        cy.window().then((win) => {
            win.i18n.setLocaleMessage('xx', {treasures: {'fh-13': {name: 'A fishhook'}}});
            win.i18n.locale = 'xx';
        });
        cy.get('td').contains('#78 The Lurker Problem').click({scrollBehavior: 'center'});

        // When treasure 13 is looted
        cy.get('#treasure-13').click();

        // Then it reads in that language, and the Fishhook is unlocked as the English text names it
        cy.get('#scenario-content').should('contain.text', 'A fishhook');
        cy.window().its('app.campaignData.campaign-fh.itemDesigns').should('deep.include', {207: true});
    });
});
