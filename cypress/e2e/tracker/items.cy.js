import utilities from "../utilities";

describe('Items', () => {

    it('It checks item designs', () => {
        cy.visit('/tracker/#/items');

        cy.get('.items-to-add-toggle').click();
        cy.get('#item-75').click();
        utilities.closeModel();
        cy.get('#items').contains('Circlet of Elements');

        // Make sure it also works after a reload!
        cy.reload(true);
        cy.get('#items').contains('Circlet of Elements');
        cy.get('.items-to-add-toggle').click();
        cy.get('#item-71').click();
        utilities.closeModel();
        cy.get('#items').contains('Boots of Levitation');

        cy.get('.items-to-add-toggle').click();
        cy.get('#item-75').click();
        utilities.closeModel();
        cy.get('#items').contains('Circlet of Elements').should('not.exist');
    });

    it('It draws a random item design', () => {
        // Given a new campaign with all 25 random item designs undrawn
        cy.visit('/tracker/#/items');
        cy.get('.items-to-add-toggle').click();
        cy.get('#draw-random-item').contains('(25)');

        // When a random item is drawn
        cy.get('#draw-random-item').click();

        // Then exactly one of the random designs (71-95) is ticked and shown
        cy.get('.mdc-dialog--open').should('exist');
        cy.window().then(win => {
            const ticked = Object.keys(win.app.campaignData.sheet.itemDesigns).map(Number);
            expect(ticked.filter(id => id >= 71 && id <= 95)).to.have.length(1);
        });
        utilities.closeModel();
        utilities.assertTableCount('items', 15);
    });

    it('It can search items by name, id and description', () => {
        cy.visit('/tracker/#/items');

        utilities.assertTableCount('items', 14);

        cy.get('[name="item-search"]').type('boots');
        utilities.assertTableCount('items', 1);

        // By id
        cy.get('[name="item-search"]').clear().type('3');
        utilities.assertTableCount('items', 2);

        // By description
        cy.get('[name="item-search"]').clear().type('move');
        utilities.assertTableCount('items', 2);
    });

    it('It can filter items', () => {
        cy.visit('/tracker/#/items');

        utilities.assertTableCount('items', 14);

        cy.get('[alt="body"]').click();
        utilities.assertTableCount('items', 3);

        cy.get('[alt="head"]').click();
        utilities.assertTableCount('items', 2);

        cy.get('[alt="small-item"]').click();
        utilities.assertTableCount('items', 3);
    });

    it('It removes an item from the game and restores it', () => {
        // Given a character owning Boots of Striding (2 in stock)
        cy.visit('/tracker/#/characters');
        utilities.openCharacter();
        cy.get('input[name="items"]').click();
        cy.get('li').contains('Boots of Striding').click();
        utilities.closeModel();

        // When it is removed from the game
        cy.visit('/tracker/#/items');
        cy.get('#items tbody tr:first').click({scrollBehavior: 'center'});
        cy.get('.mdc-dialog button.remove-from-game').click();

        // Then one copy is gone for good
        cy.get('.mdc-dialog').contains('Availability: 1 / 2');
        cy.get('.mdc-dialog').contains('Removed from game: 1');
        cy.get('.mdc-dialog button.remove-from-game').should('not.exist');
        utilities.closeModel();
        cy.get('#items tbody tr:first').contains('1 / 2');

        // And it stays removed after a reload
        cy.reload(true);
        cy.get('#items tbody tr:first').contains('1 / 2');

        // When it is restored
        cy.get('#items tbody tr:first').click({scrollBehavior: 'center'});
        cy.get('.mdc-dialog button.restore-item').click();

        // Then both copies are in stock again
        cy.get('.mdc-dialog').contains('Availability: 2 / 2');
        cy.get('.mdc-dialog').contains('Removed from game').should('not.exist');
    });

    it('It lets a party of 5+ ignore the item stock', () => {
        // Given a party of 5 where the Cragheart and Mindthief own both Boots of Striding
        cy.visit('/tracker/#/characters');
        ['Cragheart', 'Mindthief'].forEach(name => {
            utilities.openCharacter(name);
            cy.get('input[name="items"]').click();
            cy.get('li').contains('Boots of Striding').click();
            utilities.closeModel();
        });
        ['Scoundrel', 'Spellweaver', 'Tinkerer'].forEach(name => utilities.openCharacter(name));

        // When the Tinkerer opens the sold out item
        cy.visit('/tracker/#/items');
        cy.get('#items tbody tr:first').click({scrollBehavior: 'center'});

        // Then it can't be added, but the stock can be ignored
        cy.get('.mdc-dialog').contains('Availability: 0 / 2');
        cy.get('.mdc-dialog button').contains('Add').parents('button').should('be.disabled');
        cy.get('.mdc-dialog .sold-out-hint').contains('Sold out. More than 4 characters?');

        // When the item stock is ignored and the item added
        cy.get('.mdc-dialog button.ignore-item-stock').click();
        cy.get('.mdc-dialog button').contains('Add').click();

        // Then a third character owns it
        cy.get('.mdc-dialog').contains('Owned: 3 / 2');
        cy.get('.mdc-dialog .sold-out-hint').should('not.exist');
        cy.window().then((win) => {
            expect(win.app.campaignData.sheet.ignoreItemStock).to.eq(true);
        });
        utilities.closeModel();
        cy.get('#items tbody tr:first').contains('0 / 2');
    });

    it('It unlocks items from treasures', () => {
        cy.visit('/tracker?states=1_c-2_c-4_c');

        // Unlock treasure
        utilities.openScenario(4);
        cy.get('#treasure-38').parent().click();

        // The item is clickable
        cy.get('a').contains('Ring of Skulls').click();
        cy.get('h2').contains('#123');
        utilities.closeModel();

        // The item is unlocked
        cy.visit('/tracker/#/items');
        cy.get('#items').contains('Ring of Skulls');

        // Lock treasure
        cy.visit('/tracker/#/story');
        utilities.openScenario(4);
        cy.get('#treasure-38').parent().click();
        cy.get('a').contains('Ring of Skulls').should('not.exist');
        utilities.closeModel();

        // The item should still be unlocked
        cy.visit('/tracker/#/items');
        cy.get('#items').contains('Ring of Skulls');
    });

    it('It unlocks items from rewards', () => {
        cy.visit('/tracker?states=52_c');

        // Complete scenario
        utilities.openScenario(53);
        cy.get('#scenario-content label').contains('Complete').click();

        // The item is clickable
        cy.get('a').contains('Staff of Xorn').click();
        cy.get('h2').contains('#114');
        utilities.closeModel();
        utilities.closeModel();

        // The item is unlocked
        cy.visit('/tracker/#/items');
        cy.get('#items').contains('Staff of Xorn');

        // Incomplete scenario
        cy.visit('/tracker/#/story');
        utilities.openScenario(53);
        cy.get('#scenario-content label').contains('Incomplete').click();
        cy.get('a').contains('Staff of Xorn').should('not.exist');
        utilities.closeModel();

        // The item should still be unlocked
        cy.visit('/tracker/#/items');
        cy.get('#items').contains('Staff of Xorn');
    });

    it('It opens scenario modal from item modal', () => {
        cy.visit('/tracker?states=52_c-53_c');
        cy.visit('/tracker/#/items');
        utilities.scrollTo('100%', true);
        cy.get('#items tbody tr:last').click();
        cy.get('.mdc-dialog__content button').contains(53).click();
        cy.get('.mdc-dialog__content span').contains('Reward from').should('not.exist');
        cy.get('#scenario-title h2').contains('#53 Crypt Basement');
    });

    it('It can use items from other games', () => {
        cy.visit('/tracker/#/items');
        cy.get('.items-to-add-toggle').click();
        cy.get('#cross-game-items-enabled-checkbox').click();
        cy.get('#jotl-items').click();

        utilities.scrollTo('100%', true);
        cy.get('#items').contains('Jet Boots').should('exist');

        // Make sure it also works after a reload!
        cy.reload(true);
        utilities.scrollTo('100%', true);
        cy.get('#items').contains('Jet Boots').should('exist');
    });

    it('It can use items from other games in FH', () => {
        utilities.enableGame('fh');
        utilities.switchGame('fh');

        cy.visit('/tracker/#/items');
        cy.get('.items-to-add-toggle').click();
        utilities.scrollTo('50%');
        cy.get('#cross-game-items-enabled-checkbox').click();
        cy.get('#gh25').click();

        utilities.scrollTo('100%', true);
        cy.get('#items').contains('Jagged Sword').should('exist');

        // Make sure it also works after a reload!
        cy.reload(true);
        utilities.scrollTo('100%', true);
        cy.get('#items').contains('Jagged Sword').should('exist');
    });

    it('It can flip a flip item\'s card in the item modal', () => {
        utilities.enableGame('fh');
        utilities.switchGame('fh');

        cy.visit('/tracker/#/items');

        cy.window().then((win) => {
            const item = (id) => win.app.items.firstWhere('id', 'fh-' + id);
            expect(item(225)._slot).eq('One Hand');
            expect(item(224)._source).eq('Scenario 60');
            expect(item(39)._source).contains('Personal Quest 19');
        });

        cy.get('.items-to-add-toggle').click();
        cy.get('#item-39').click();
        utilities.closeModel();
        cy.get('#items').contains('Abyss Axe');

        cy.get('.items-to-add-toggle').click();
        cy.get('#item-67').click();
        utilities.closeModel();

        cy.get('#items').contains('Converging Lenses').click();
        cy.get('.mdc-dialog').contains('h2', '#067');

        // Starts on the front, flipping via the button shows the back.
        cy.get('.mdc-dialog .flip-card .inner').should('not.have.class', 'flipped');
        cy.get('.mdc-dialog').contains('button', 'flip').click();
        cy.get('.mdc-dialog .flip-card .inner').should('have.class', 'flipped');

        // The whole card image is clickable too, and flips back to the front.
        cy.get('.mdc-dialog .flip-card').parent().click();
        cy.get('.mdc-dialog .flip-card .inner').should('not.have.class', 'flipped');
    });

    it('It can add items to characters', () => {
        // Campaign with Brute without items
        utilities.visitShared('/tracker/#/shared/1/local/N4Rozg5gFgtAjAIgFyjAFxASwL4BpzQwBMADEcqhjvpLKQMwXhV4F0kAsT6WrtxJAKzcWNQqQBsI3mPYB2adXAAzAMYwAnFJTMZIAIYQAwgCUm+sAG0EAcVMBZBAF1W+uycc79AdxBx8qgD2-iAANiAkfFDACPoATqpQmABuAKYAJkZQ8fqqaKlxYBR4CIk5eQUAqgB2oYGqANZFKAgAQmZIfrgIRgASyF0IAMoA6gP+CAAqAJLj3UNGcwj2k+OsZTGpGoJycNscMOkSWjAcqhKpMAAcEnBEmnKCJCQS+kTHqVxIbWYlqphoACeFAQiE6E3I4O6jChCC+g2EsO0gwUsKuSw0SzgJCxYMGdyxMPx8ImcER+ORpNR+PRsL2S1IDLxEMhgyIRIhJO6RHJEMp3OpENpbMxsPoOPBfzigTAYBs+gAtqlpvkFc0YtABiRugArQJoUJa7qqZoRKUyuWK5WqsAAUWq+gARqEMkaQOltVh0sBWAAHTAhOLahDS-TpEHM7lLDndLkIXndfkIQXdYUTUX4iX4yOg1mkmOguNkrFJuAp0Fp7r02GMms5oh57kFohxnkMpNEctESsIIgZibitb4ACuPr+2TiuXycRgWx2e0EByOJzOF2ut3uGkez1e7w0nxBTswoQBmFS6pKR5PQIACgUADKpNKGlqQ6rD0KhaHId+f2M-j8v3jAC-wQbRfyA1EINTECgNFCDx1SRoL26CBAlCcMkGDTBMJ+BBugBVI1WKboXWfZAJgdJVkDaOJh3yfCEF9AomhIhAAEdh3PNA2LiVI0EwPilWqNBmmDYdhxwmi512fZDmOCRTnOS4bjuB4nheN4Pi4boAA9fWQSJsCAA/items');

        cy.get('#items tbody tr:first').click({ scrollBehavior: 'center' });
        cy.get('.mdc-button').contains('add').click();

        utilities.closeModel();
        cy.visit('/tracker/#/characters');

        cy.get('#items-bedges').contains('Boots of Striding').should('exist');
    });

    it('It shows item availability and can remove items to characters', () => {
        // Campaign with Brute #001 Boots of Striding
        utilities.visitShared('/tracker/#/shared/1/local/N4RozgjARAXKYBcQEsC+AacBOAbLeSamYAFsFAIYBOAxicgG4CmAJgMInUU0JNVj4MUOlx58AqgDsANgHsaAawFwoAIQBKsEBHRQ2ACS06oAZQDqR3QBUAkpdNt7AWStGMIEeQAsAIywsaLAAOLABaAHZAgCZQrywAMx9QnwAGAFYvUJYcJi8vRKjwih8fWDVNIRpkBABPfChoGG1dKPsAZnsvezT7PCbjcPsg+yx7CBSxxuaG1v7dCA65hq6liB7VvumIQdXh1dGlqInDqeMo2emoxcuVy-XLzbOdy73Lg+m24+13FhTMZBYwHcAAdkDoQFQ-lAqLIKCx6qcWu1Ot1evZnsZXsZ3sZxpMxhdcddcbdcfdcY95hj5lj5jiWl8zoioOd7Fc2aSWuSWpSWdSWbSWfSoJ83JgAK5A3QADzY0nFTGU5CmUIuUOuUNuUPuUM2UOeUNeUPeKVQlU4VG4vCosT8AWCYUiWBicUSyXSmWyuXyPkKxVKKjoTEUSqEAHNZNJ4TAoQCyhooLpqkwALZKhpiqDSJjMaSwYySCgppjxqji3iJqDAvhKerHADaIBSAF15rBGy2kTAO5hOyL203W1AVj3B7p1h2h31R32dpPdHsZ0ODvOGg3B0JxeK4zBh3bAiEItFYgkkqkMlkcnkCkUSpXpcDYKbUEA/items');

        cy.get('#items').contains('1 / 2');
        cy.get('#items tbody tr:first').click({ scrollBehavior: 'center' });
        cy.get('.mdc-dialog').contains('Availability: 1 / 2');
        cy.get('.mdc-dialog').contains('Prosperity 1');
        cy.get('.mdc-button').contains('remove').click();

        utilities.closeModel();
        cy.visit('/tracker/#/characters');

        cy.get('#items-bedges').contains('Boots of Striding').should('not.exist');
    });

    it('cant add items in read only mode', () => {
        // Campaign with Brute #001 Boots of Striding
        utilities.visitShared('/tracker/#/shared/1/local/N4RozgjARAXKYBcQEsC+AacBOAbLeSamYAFsFAIYBOAxicgG4CmAJgMInUU0JNVj4MUOlx58AqgDsANgHsaAawFwoAIQBKsEBHRQ2ACS06oAZQDqR3QBUAkpdNt7AWStGMIEeQAsAIywsaLAAOLABaAHZAgCZQrywAMx9QnwAGAFYvUJYcJi8vRKjwih8fWDVNIRpkBABPfChoGG1dKPsAZnsvezT7PCbjcPsg+yx7CBSxxuaG1v7dCA65hq6liB7VvumIQdXh1dGlqInDqeMo2emoxcuVy-XLzbOdy73Lg+m24+13FhTMZBYwHcAAdkDoQFQ-lAqLIKCx6qcWu1Ot1evZnsZXsZ3sZxpMxhdcddcbdcfdcY95hj5lj5jiWl8zoioOd7Fc2aSWuSWpSWdSWbSWfSoJ83JgAK5A3QADzY0nFTGU5CmUIuUOuUNuUPuUM2UOeUNeUPeKVQlU4VG4vCosT8AWCYUiWBicUSyXSmWyuXyPkKxVKKjoTEUSqEAHNZNJ4TAoQCyhooLpqkwALZKhpiqDSJjMaSwYySCgppjxqji3iJqDAvhKerHADaIBSAF15rBGy2kTAO5hOyL203W1AVj3B7p1h2h31R32dpPdHsZ0ODvOGg3B0JxeK4zBh3bAiEItFYgkkqkMlkcnkCkUSpXpcDYKbUEA/items');

        // Wait until the shared campaign is imported, otherwise the import resets the read only story.
        cy.location('hash').should('eq', '#/items');
        cy.get('#items tbody tr:first').should('contain', '1 / 2');

        utilities.setReadOnly().then(() => {
            cy.get('.items-to-add-dropdown').should('not.exist');
            cy.get('#items tbody tr:first').click({ scrollBehavior: 'center' });
            cy.get('.mdc-button').should('be.disabled');
        });
    });

    // TODO: it can buy items
    // TODO: it can sell items

    it('It rewards Armor of Empathy for FH scenario 60', () => {
        utilities.enableGame('fh');
        utilities.switchGame('fh');
        cy.visit('/tracker/#/story');

        utilities.scenarios().then((scenarios) => {
            expect(scenarios.firstWhere('id', 60).rewardItems().values().all().map(Number)).to.include(224);
        });
    });

    it('It shows a treasure text whose item reference doesn\'t exist', () => {
        // Given Forgotten Circles scenario 102 is unlocked, which needs "Knowledge is Power" twice
        cy.visit('/tracker');
        utilities.switchGame('fc');
        cy.window().then((win) => {
            const campaignData = JSON.parse(win.localStorage.getItem(win.app.campaignId));
            [96, 97].forEach(id => campaignData['scenario-fc-' + id] = {state: 'complete'});
            campaignData['scenario-fc-98'] = {state: 'complete', choice: '102,103', promptChoice: 1};
            campaignData['scenario-fc-102'] = {state: 'incomplete'};
            campaignData['achievement-GKIP'] = {awarded: true, count: 2, lost: false};
            campaignData['achievement-GKIP2'] = {awarded: true, count: 1, lost: false};
            win.localStorage.setItem(win.app.campaignId, JSON.stringify(campaignData));
        });
        cy.reload();

        // When treasure 86 is looted, whose text reads "(see page 25 of the main book)" like an item id
        utilities.openScenario(102);
        cy.get('.mdc-dialog--open').contains('Bazaar of Knowledge');
        cy.get('.mdc-dialog--open button').contains('Show treasures').click();
        cy.get('#treasure-86').parent().click();

        // Then its text shows and no item design is stored for it
        cy.get('#scenario-content').contains('Forecast of the Inevitable');
        cy.window().its('app.campaignData.sheet.itemDesigns').should('not.have.property', 'page 25 of the main book');
    });

    it('It compares items side by side and opens one', () => {
        // Given the items page
        cy.visit('/tracker/#/items');

        // When two items are picked in the compare modal
        cy.get('#compare-items').click();
        cy.get('input[name="compare-item-search"]').click();
        cy.get('input[name="compare-item-search"]').type('boots');
        cy.get('.compare-items-modal li').contains('Boots of Striding').click();
        cy.get('.compare-items-modal li').contains('Winged Shoes').click();

        // Then the search field is emptied for the next pick
        cy.get('input[name="compare-item-search"]').should('have.value', '');

        // Then their cards show next to each other, in picked order
        cy.get('#compare-items-cards img').then($images => {
            expect([...$images].map(image => image.alt)).to.deep.equal(['Boots of Striding', 'Winged Shoes']);
        });

        // And clicking a card opens its item modal
        cy.get('#compare-items-cards img[alt="Winged Shoes"]').click();
        cy.get('.mdc-dialog--open .mdc-dialog__title').contains('#002');
    });
});
