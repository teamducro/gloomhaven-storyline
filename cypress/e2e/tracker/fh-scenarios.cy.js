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
            win.i18n.setLocaleMessage('xx', {treasures: {'fh-13': 'A fishhook'}});
            win.i18n.locale = 'xx';
        });
        cy.get('td').contains('#78 The Lurker Problem').click({scrollBehavior: 'center'});

        // When treasure 13 is looted
        cy.get('#treasure-13').click();

        // Then it reads in that language, and the Fishhook is unlocked as the English text names it
        cy.get('#scenario-content').should('contain.text', 'A fishhook');
        cy.window().its('app.campaignData.campaign-fh.itemDesigns').should('deep.include', {207: true});
    });

    it('hides the chosen scenario when a parent of the decision is undone', () => {
        // Given Nerve Center (44) is complete and its first option revealed 59
        const completed = Object.fromEntries([0, 1, 2, 8, 16, 26, 36].map(id => [`scenario-fh-${id}`, {state: 'complete'}]));
        cy.window().then((win) => win.localStorage.setItem('local', JSON.stringify({
            ...completed,
            'scenario-fh-4': {state: 'complete', choice: '6,7,8', promptChoice: 1},
            'scenario-fh-44': {state: 'complete', choice: 59, promptChoice: 1},
        })));
        cy.reload();
        cy.window().its('app.scenarios').should('exist');
        state(59).should('eq', 'incomplete');

        // When 36, which leads to 44, is undone
        cy.window().then(({app}) => {
            app.scenarioRepository.changeState(36, 'incomplete');
            app.scenarioValidator.validate();
        });

        // Then
        state(44).should('eq', 'hidden');
        state(59).should('eq', 'hidden');
    });
});
