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
        cy.window().then((win) => {
            const campaignData = JSON.parse(win.localStorage.getItem(win.app.campaignId) || '{}');
            campaignData['scenario-fh-78'] = {state: 'complete'};
            win.localStorage.setItem(win.app.campaignId, JSON.stringify(campaignData));
        });
        cy.reload();
        cy.visit('/tracker/#/scenarios');
        cy.get('td').contains('#78 The Lurker Problem').click({scrollBehavior: 'center'});

        // When treasure 13 is looted
        cy.get('#treasure-13').click();

        // Then the Fishhook is unlocked, and stays unlocked when the treasure is unticked
        cy.window().its('app.campaignData.campaign-fh.itemDesigns').should('deep.include', {207: true});
        cy.get('#treasure-13').click();
        cy.window().its('app.campaignData.campaign-fh.itemDesigns').should('deep.include', {207: true});
    });
});
