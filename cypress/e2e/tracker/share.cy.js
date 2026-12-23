import utilities from "../utilities";
import LZString from "lz-string";

describe('Share', () => {

    it('It can share with new link format', () => {
        // Straight to the tracker: the website redirect is covered by the next test, and slows a cold start past the timeout.
        utilities.visitShared('/tracker/#/shared/1/local/N4RozgjARAXKYBcQGMC+AaEBDA5gYQCVZQswBtKAcUIFkoBdDbaguubAdxAk2QHseIADYgADEywAFAGIBlYp268BmEeMxgATAsQomYAMw6kAS30AWYyDOogA');

        utilities.isNodeVisible(1);
        utilities.isNodeVisible(2);
        utilities.isNodeIncomplete(3);
        utilities.isNodeIncomplete(4);
    });

    it('It redirects to the correct page after sharing', () => {
        cy.visit('#/shared/1/local/N4RozgjARAXKYBcQGMC+AaEBDA5gYQCVZQswBtKAcUIFkoBdDbaguubAdxAk2QHseIADYgADEywAFAGIBlYp268BmEeMxgATAsQomYAMw6kAS30AWYyDOogA/items');

        cy.url().should('include', '/items');
        cy.get('#items').contains('Boots of Striding');
    });

    it('It shows an error message on invalid version', () => {
        let alerted = false;
        cy.on('window:alert', message => alerted = message);

        cy.visit('#/shared/9999/local/N4RozgjARAXKYBcQGMC+AaEBDA5gYQCVZQswBtKAcUIFkoBdDbaguubAdxAk2QHseIADYgADEywAFAGIBlYp268BmEeMxgATAsQomYAMw6kAS30AWYyDOogA');

        cy.get('.toast').contains('incompatible').should('exist');
    });

    it('It shows an error message on failed storage id', () => {
        let alerted = false;
        cy.on('window:alert', message => alerted = message);

        cy.visit('#/shared/1/invalid/N4RozgjARAXKYBcQGMC+AaEBDA5gYQCVZQswBtKAcUIFkoBdDbaguubAdxAk2QHseIADYgADEywAFAGIBlYp268BmEeMxgATAsQomYAMw6kAS30AWYyDOogA');

        cy.get('.toast').contains('incompatible').should('exist');
    });

    it('It shows an error message when decoding failed', () => {
        let alerted = false;
        cy.on('window:alert', message => alerted = message);

        cy.visit('#/shared/1/local/N4RozgjARAXKYBcQGMC+AaEBDA5gYQCVZQswBtKAcUIFkoBdDbaguubAdxAk2QHseI');

        cy.get('.toast').contains('incompatible').should('exist');
    });

    it('It shows an error message for a truncated or corrupt link', () => {
        const party = 'N4RozgjARAXKDGALAdgVwDboDQmVKOADvGpjmAC4gCWOFA2gLoC+OAhgOYDCASrKGzD0oAcV4BZKC3ZiekuCDYB3EBBzwA9mpDoQABlbhECRG3qqc2q5Zv6ce+47vOHLp672McAEwh7-ONTewFAA7NAwdmEATLBRoQDMcQ5hACzJWGEArBlhAGy5oaGFAByFAJy5JXpVEVElsZEpJUlNmSXpbVAlOV0lBX3FfWV9lV3lNeN1KeWNUeWt853zvfqGeABiGhoABABCbABOBCCE1HlZOIfRrqjmHu6PLizMQA';
        // Readable, but not a campaign this app wrote: a model that isn't an object, a diary entry without a list of changes
        const malformed = [{sheet: 'notes'}, {sheet: {notes: 'Shared'}, diary: [['gh', '1', '1', '1', 'changes', '', '', 0, 0]]}]
            .map(campaign => LZString.compressToEncodedURIComponent(JSON.stringify(campaign)));
        [party.slice(0, party.length / 2), 'invalid', 'garbage', 'zzzz', ...malformed].forEach((data) => {
            // Given a local campaign with progress
            cy.visit('/tracker/#/story');
            cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({sheet: {notes: 'My campaign'}})));

            // When a cut-off or corrupt link is opened
            cy.visit(`/tracker/#/shared/1/local/${data}`);

            // Then it says the link is incompatible, goes to the story and keeps the campaign
            cy.get('.toast').contains('incompatible');
            cy.location('hash').should('eq', '#/story');
            cy.window().then(win => expect(JSON.parse(win.localStorage.getItem('local'))).to.deep.eq({sheet: {notes: 'My campaign'}}));
        });
    });

    ['jotl', 'gh2'].forEach(game => {
        it(`It imports an old link into Gloomhaven while ${game} is open`, () => {
            // Given another game is open
            utilities.enableGame(game);
            utilities.switchGame(game);
            const alert = cy.stub();
            cy.on('window:alert', alert);

            // When an old link is opened, with a scenario that doesn't exist and with scenarios the open game doesn't have
            cy.visit('/tracker?groups=CR_GCRM&states=1_c-2_c-13_c-76_i-999_c&choices=13_15-999_1&promptChoices=999_1&treasures=999_1-1_7');

            // Then the rest is imported into the first edition of Gloomhaven
            cy.wrap(alert).should('have.been.calledOnce');
            cy.window().its('app.game').should('eq', 'gh');
            cy.window().its('app.campaignData').should(campaign => {
                expect(campaign['scenario-gh-1'].state).to.equal('complete');
                expect(campaign['scenario-gh-1'].treasures).to.deep.equal([7]);
                expect(campaign['scenario-gh-13'].choice).to.equal(15);
                expect(campaign['scenario-gh-2'].state).to.equal('complete');
                expect(campaign['scenario-gh-76'].state).to.equal('incomplete');
                expect(campaign[`scenario-${game}-1`]?.state).not.to.equal('complete');
            });
        });
    });

    describe('With progress in the local campaign', () => {
        beforeEach(() => {
            cy.visit('/tracker/#/story');
            cy.window().then(win => win.localStorage.setItem('local', JSON.stringify({sheet: {notes: 'My campaign'}})));
            cy.reload();
        });

        it('It asks before it replaces the campaign with the shared party sheet', () => {
            // When a shared link is opened
            cy.visit('/tracker/#/shared/1/local/N4RozgjARAXKDGALAdgVwDboDQmVKOADvGpjmAC4gCWOFA2gLoC+OAhgOYDCASrKGzD0oAcV4BZKC3ZiekuCDYB3EBBzwA9mpDoQABlbhECRG3qqc2q5Zv6ce+47vOHLp672McAEwh7-ONTewFAA7NAwdmEATLBRoQDMcQ5hACzJWGEArBlhAGy5oaGFAByFAJy5JXpVEVElsZEpJUlNmSXpbVAlOV0lBX3FfWV9lV3lNeN1KeWNUeWt853zvfqGeABiGhoABABCbABOBCCE1HlZOIfRrqjmHu6PLizMQA/party');

            // Then the campaign is only replaced after confirming
            cy.get('[data-test="shared-confirm"]').contains('Replace local campaign?');
            cy.window().its('app.campaignData.sheet.notes').should('equal', 'My campaign');
            cy.get('[data-test="shared-replace"]').click();
            cy.url().should('include', '#/party');
            cy.get('#notes').should('have.value', 'Foo Bar');
            cy.get('input[aria-labelledby="reputation"]').should('have.value', '20');
            cy.get('input[aria-labelledby="donations"]').should('have.value', '1000');
            cy.get('input#p-35').should('be.checked');
            cy.get('input#p-65').should('be.checked');
            cy.get('span').contains('064–070').prev().find('input').should('be.checked');
        });

        it('It keeps the campaign when cancelled', () => {
            // When a shared link is opened and cancelled
            cy.visit('/tracker/#/shared/1/local/N4RozgjARAXKDGALAdgVwDboDQmVKOADvGpjmAC4gCWOFA2gLoC+OAhgOYDCASrKGzD0oAcV4BZKC3ZiekuCDYB3EBBzwA9mpDoQABlbhECRG3qqc2q5Zv6ce+47vOHLp672McAEwh7-ONTewFAA7NAwdmEATLBRoQDMcQ5hACzJWGEArBlhAGy5oaGFAByFAJy5JXpVEVElsZEpJUlNmSXpbVAlOV0lBX3FfWV9lV3lNeN1KeWNUeWt853zvfqGeABiGhoABABCbABOBCCE1HlZOIfRrqjmHu6PLizMQA/party');
            cy.get('[data-test="shared-cancel"]').click();

            // Then the campaign is unchanged
            cy.url().should('include', '#/party');
            cy.get('#notes').should('have.value', 'My campaign');
            cy.window().then(win => expect(JSON.parse(win.localStorage.getItem('local')).sheet.notes).to.equal('My campaign'));
        });
    });

    it('It shows one "Copied" tooltip for a copied link', () => {
        // Given the share window
        cy.visit('/tracker/#/story');
        cy.window().its('app.scenarios').should('exist');
        cy.window().then(win => win.app.$bus.$emit('open-share-modal'));

        // When the copy icon is clicked
        cy.get('.mdc-dialog--open img[alt="copy-link"]').click();

        // Then there is one tooltip
        cy.get('.tippy-box').should('have.length', 1).and('have.text', 'Copied');
        cy.get('.tippy-box').should('not.exist');

        // When the link in the text is clicked, there is one as well
        cy.get('.mdc-dialog--open a.link').click();
        cy.get('.tippy-box').should('have.length', 1).and('have.text', 'Copied');
    });
});
