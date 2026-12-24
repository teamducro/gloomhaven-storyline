import utilities from "../utilities";

describe('Crimson Scales scenarios', () => {

    beforeEach(() => {
        utilities.enableGame('cs');
        cy.visit('/tracker');
        utilities.switchGame('cs');
    });

    it('It lists the treasure of a scenario', () => {
        // Given scenarios 1 to 4 are complete so scenario 5 is unlocked
        [1, 2, 3, 4].forEach((id) => utilities.completeScenario(id));

        // When opening scenario 5 and showing its treasures
        utilities.openScenario(5);
        cy.get('button').contains('Show treasures').click();

        // Then treasure 45 is listed and shows its reward once looted
        cy.get('#treasure-45').parent().click();
        cy.get('#scenario-content').contains('One random “Stone” item (Item 94-100)');
    });

    it('It shows scenario 6 once scenario 4 is complete, required until scenario 5 is', () => {
        // Given
        [1, 2, 3].forEach((id) => utilities.completeScenario(id));
        utilities.isNodeHidden(6);

        // When
        utilities.completeScenario(4);

        // Then
        utilities.isNodeRequired(6);
        cy.get('#storyline [id="4-6"]').should('be.visible');

        // When scenario 5 gives its party achievement "Ooze Destroyed"
        utilities.completeScenario(5);

        // Then
        utilities.isNodeIncomplete(6);
    });

    it('It unlocks the add-on item design of a completed add-on scenario', () => {
        // Given add-on scenario AA1 is unlocked
        cy.window().then((win) => {
            const campaignData = JSON.parse(win.localStorage.getItem(win.app.campaignId));
            campaignData['scenario-cs-AA1'] = {state: 'incomplete'};
            win.localStorage.setItem(win.app.campaignId, JSON.stringify(campaignData));
        });
        cy.reload();

        // When it is completed
        cy.visit('/tracker/#/scenarios');
        cy.get('td').contains('The Riches of the Steelsilk').click({scrollBehavior: 'center'});
        cy.get('#scenario-content label').contains('Complete').click();

        // Then the design of its reward "AA01" is stored under the data id, and the reward links to the item
        cy.window().its('app.campaignData.sheet-cs.itemDesigns').should('deep.eq', {aa01: true});
        cy.get('#scenario-content a').contains('Rockspine Bulwark').click();
        cy.get('.mdc-dialog--open').contains('Rockspine Bulwark');
    });

    it('It shows scenario 5 once complete', () => {
        // Given scenarios 1 to 5 are complete
        [1, 2, 3, 4, 5].forEach((id) => utilities.completeScenario(id));

        // When opening scenario 5
        utilities.openScenario(5);

        // Then the modal shows its content without a reward
        cy.get('.mdc-dialog--open').contains('Blood of the Oozes');
        cy.get('#scenario-content').contains('Reward').should('not.exist');
    });

    it('It enables enhancements with the "Accomplished Mercenaries" party achievement', () => {
        // Given a Crimson Scales campaign without enhancements
        cy.window().its('app.campaignData').should((data) => expect(data['sheet-cs']?.enhancementsEnabled).not.eq(true));

        // When "Accomplished Mercenaries" is added on the Achievements page
        cy.visit('/tracker/#/achievements');
        cy.get('button').contains('add').click();
        cy.get('input[name=achievement-to-add]').type('accomplished');
        cy.get('li').contains('Accomplished Mercenaries').click();

        // Then enhancements are enabled
        cy.window().its('app.campaignData').its('sheet-cs').its('enhancementsEnabled').should('eq', true);
    });

    it('It does not count a looted treasure that moved to another scenario', () => {
        // Given a campaign looted treasure 6 in scenario 16, where it was listed before it moved to scenario 17
        cy.window().then((win) => {
            const campaignData = JSON.parse(win.localStorage.getItem(win.app.campaignId));
            campaignData['scenario-cs-16'] = {state: 'incomplete', treasures: [6]};
            win.localStorage.setItem(win.app.campaignId, JSON.stringify(campaignData));
        });

        // When the campaign is loaded
        cy.reload();

        // Then scenario 16 does not count as fully looted: its own treasure 34 is still there
        utilities.scenarios().then((scenarios) => {
            const scenario = scenarios.firstWhere('id', 16);
            expect(scenario.treasures).deep.eq([34]);
            expect(scenario.unlockedTreasures).deep.eq([6]);
            expect(scenario.lootedAllTreasures).eq(false);
        });
    });

    it('It unlocks Sinking Kingpin and the treasure item of Mind Your Manners', () => {
        // Given add-on scenario RM1 is unlocked
        cy.window().then((win) => {
            const campaignData = JSON.parse(win.localStorage.getItem(win.app.campaignId));
            campaignData['scenario-cs-RM1'] = {state: 'incomplete'};
            win.localStorage.setItem(win.app.campaignId, JSON.stringify(campaignData));
        });
        cy.reload();
        utilities.scenarios().then((scenarios) => expect(scenarios.firstWhere('id', 'RM2').state).eq('hidden'));

        // When it is completed
        cy.visit('/tracker/#/scenarios');
        cy.get('td').contains('Mind Your Manners').click({scrollBehavior: 'center'});
        cy.get('#scenario-content label').contains('Complete').click();
        utilities.closeModel();

        // Then RM2 is unlocked
        utilities.scenarios().then((scenarios) => expect(scenarios.firstWhere('id', 'RM2').state).eq('incomplete'));

        // When its treasure is looted
        cy.get('td').contains('Mind Your Manners').click({scrollBehavior: 'center'});
        cy.get('#treasure-RM1-01').parent().click();

        // Then the treasure shows the Grisly Boots and unlocks their design
        cy.get('#scenario-content').contains('“Grisly Boots” (Item RM02)');
        cy.window().its('app.campaignData.sheet-cs.itemDesigns').should('deep.eq', {rm02: true});
    });

    it('It unlocks only the item kept after two kills in Capstone Test', () => {
        // Given add-on scenario QA1 is unlocked
        cy.window().then((win) => {
            const campaignData = JSON.parse(win.localStorage.getItem(win.app.campaignId));
            campaignData['scenario-cs-QA1'] = {state: 'incomplete'};
            win.localStorage.setItem(win.app.campaignId, JSON.stringify(campaignData));
        });
        cy.reload();

        // When it is completed with two kills, keeping the Spider Climb Gloves
        cy.visit('/tracker/#/scenarios');
        cy.get('td').contains('Capstone Test').click({scrollBehavior: 'center'});
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('label').contains('keep “Spider Climb Gloves”').click();
        cy.get('.mdc-dialog--open button').contains('Choose').click();

        // Then only the gloves are unlocked
        cy.window().its('app.campaignData.sheet-cs.itemDesigns').should('deep.eq', {qa03: true});
    });
});
