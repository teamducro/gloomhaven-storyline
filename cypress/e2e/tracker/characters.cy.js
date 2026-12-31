import utilities from "../utilities";

// Through the menu, like a player: the URL only changes once the page is there. In Cypress the drawer covers the page.
const openPage = page => cy.get(`.mdc-drawer a[href="#/${page}"]`).first().click({force: true});

describe('Character', () => {

    it('It can have one character in a party at the time', () => {
        cy.visit('/tracker/#/characters');

        cy.get('input[name="name"]').should('have.value', 'Brute');
        cy.contains('Perks');
        cy.contains('Remove two cards');
        cy.contains('Items');
        cy.contains('Battle Goals');
        cy.contains('Additional notes');
        cy.contains('Retire');

        utilities.openCharacter();

        cy.contains('Ignore negative scenario effects');
        cy.get('.items-to-add-dropdown').click();
        cy.get('li.add-character').contains('Cragheart').contains('Cragheart').parent().should('have.class', 'grayscale');
    });

    it('It switches between a character, its abilities and other pages in the mobile menu', () => {
        // Given a character on a phone
        cy.visit('/tracker/#/characters');
        utilities.openCharacter();
        cy.viewport(400, 800);
        cy.get('#mobile-character-menu').invoke('val').should('match', /^[0-9a-f-]{36}$/);

        // When its abilities are picked
        cy.get('#mobile-character-menu option[value$="|abilities"]').then(option => {
            cy.get('#mobile-character-menu').select(option.val(), {force: true});
        });

        // Then the abilities show and stay picked
        cy.get('#mobile-character-menu').invoke('val').should('match', /\|abilities$/);
        cy.get('label[for=mobile-character-menu]').should('contain', 'Abilities');

        // When the items are picked
        cy.get('#mobile-character-menu').select('items', {force: true});

        // Then the items page opens
        cy.url().should('include', '#/items');
    });

    it('It can choose a retired character\'s class again', () => {
        const story = {id: 1, name: 'Synced', data: {}, expires_at: '2099-01-01'};
        cy.intercept('PUT', '**/stories/1', (req) => req.reply(story));

        // A cloud campaign archives retired characters instead of removing them.
        cy.visit('/tracker/#/characters');
        cy.window().then((win) => {
            win.localStorage.setItem('campaignId', JSON.stringify('_1'));
            win.localStorage.setItem('stories', JSON.stringify([story]));
        });
        cy.reload();

        utilities.openCharacter();
        cy.get('button').contains('Retire').click();
        cy.get('.mdc-dialog.mdc-dialog--open button').contains('Retire').click();

        cy.get('.items-to-add-dropdown').click();
        cy.get('li.add-character').contains('Cragheart').parent().should('not.have.class', 'grayscale');
        cy.get('li.add-character').contains('Cragheart').click();
        cy.window().then((win) => {
            const sheet = win.app.campaignData.sheet;
            expect(Object.values(sheet.characters)).to.deep.eq(['CH']);
            expect(Object.values(sheet.archivedCharacters)).to.deep.eq(['CH']);
            // The first Cragheart retirement adds City and Road event 46, once
            expect(sheet.city).to.have.property('46', true);
            expect(sheet.road).to.have.property('46', true);
            expect(sheet.classEventsAdded).to.deep.eq({CH: ['retire']});
        });
    });

    it('It does not add the retirement events again for a class retired before they were added automatically', () => {
        const story = {id: 1, name: 'Synced', data: {}, expires_at: '2099-01-01'};
        cy.intercept('PUT', '**/stories/1', (req) => req.reply(story));
        cy.visit('/tracker/#/characters');
        cy.window().then((win) => {
            win.localStorage.setItem('campaignId', JSON.stringify('_1'));
            win.localStorage.setItem('stories', JSON.stringify([story]));
        });
        cy.reload();
        utilities.openCharacter();
        cy.get('button').contains('Retire').click();
        cy.get('.mdc-dialog.mdc-dialog--open button').contains('Retire').click();

        // Given an older campaign: a retired Cragheart, its events removed by hand, nothing tracked in classEventsAdded
        cy.window().then((win) => {
            const campaignData = JSON.parse(win.localStorage.getItem('_1'));
            delete campaignData.sheet.classEventsAdded;
            delete campaignData['migrated-class-events-sheet'];
            campaignData.sheet.city = {};
            campaignData.sheet.road = {};
            win.localStorage.setItem('_1', JSON.stringify(campaignData));
        });
        cy.reload();

        // When retiring a new Cragheart
        cy.get('.items-to-add-dropdown').click();
        cy.get('li.add-character').contains('Cragheart').click();
        cy.get('button').contains('Retire').click();
        cy.get('.mdc-dialog.mdc-dialog--open button').contains('Retire').click();

        // Then City and Road event 46 aren't added again
        cy.window().then((win) => {
            const sheet = win.app.campaignData.sheet;
            expect(Object.values(sheet.archivedCharacters)).to.deep.eq(['CH', 'CH']);
            expect(sheet.city).not.to.have.property('46');
            expect(sheet.road).not.to.have.property('46');
            expect(sheet.classEventsAdded).to.deep.eq({CH: ['unlock', 'retire']});
        });
    });

    it('It can edit and remove an archived character', () => {
        // Given a cloud campaign with an abandoned Cragheart
        const story = {id: 1, name: 'Synced', data: {}, expires_at: '2099-01-01'};
        let lastPayload = null;
        cy.intercept('PUT', '**/stories/1', (req) => {
            lastPayload = JSON.parse(req.body.data);
            req.reply(story);
        });
        cy.visit('/tracker/#/characters');
        cy.window().then((win) => {
            win.localStorage.setItem('campaignId', JSON.stringify('_1'));
            win.localStorage.setItem('stories', JSON.stringify([story]));
        });
        cy.reload();
        utilities.openCharacter();
        cy.get('button').contains('Abandon').click();
        cy.get('.mdc-dialog--open').contains('It\'s archived, so you can restore or remove it later.');
        cy.get('#abandon-character').click();

        cy.window().then((win) => {
            const sheet = win.app.campaignData.sheet;
            expect(sheet.characters).to.deep.eq({});
            expect(Object.values(sheet.archivedCharacters)).to.deep.eq(['CH']);
            // Abandoning adds no class events
            expect(sheet).not.to.have.property('classEventsAdded');
            expect(sheet.city['46']).not.to.eq(true);
        });
        cy.get('button').contains('Restore').should('exist');

        cy.window().then((win) => {
            const uuid = Object.keys(win.app.campaignData.sheet.archivedCharacters)[0];

            // When it is selected again from the menu and its gold is changed
            win.app.$bus.$emit('select-character', uuid);
            cy.get('input[aria-labelledby="gold"]').clear({force: true}).type('20{enter}');

            // Then the change is stored
            cy.window().its(`app.campaignData.character-${uuid}.gold`).should('eq', 20);

            // When it is removed
            cy.get('button').contains('Remove').click();
            cy.get('.mdc-dialog.mdc-dialog--open button').contains('Remove').click();

            // Then its key is a tombstone and the sheet no longer holds it
            cy.window().its('app.campaignData').should((campaignData) => {
                expect(campaignData[`character-${uuid}`]).to.eq(null);
                expect(campaignData.sheet.archivedCharacters).to.deep.eq({});
            });
            // The server deletes a key only when it is sent as null
            cy.wrap(null).should(() => {
                expect(lastPayload['character-' + uuid]).to.eq(null);
            });
        });
    });

    it('It can edit a restored character', () => {
        // Given a cloud campaign with an abandoned and restored Cragheart
        const story = {id: 1, name: 'Synced', data: {}, expires_at: '2099-01-01'};
        cy.intercept('PUT', '**/stories/1', (req) => req.reply(story));
        cy.visit('/tracker/#/characters');
        cy.window().then((win) => {
            win.localStorage.setItem('campaignId', JSON.stringify('_1'));
            win.localStorage.setItem('stories', JSON.stringify([story]));
        });
        cy.reload();
        utilities.openCharacter();
        cy.get('button').contains('Abandon').click();
        cy.get('#abandon-character').click();
        cy.get('button').contains('Restore').click();

        cy.window().then((win) => {
            const uuid = Object.keys(win.app.campaignData.sheet.characters)[0];

            // When it is selected again from the menu and its gold is changed
            win.app.$bus.$emit('select-character', uuid);
            cy.get('input[aria-labelledby="gold"]').clear({force: true}).type('30{enter}');

            // Then the change is stored
            cy.window().its(`app.campaignData.character-${uuid}.gold`).should('eq', 30);
        });
    });

    it('It lets the class events be removed and added by hand', () => {
        // Given an unlocked class added its city event 31
        cy.visit('/tracker/#/party');
        utilities.scrollTo('100%', true);
        cy.get('#character-SK').click();
        cy.window().then((win) => {
            const sheet = win.app.campaignData.sheet;
            expect(sheet.city).to.have.property('31', true);
            expect(sheet.road).to.have.property('31', true);
        });
        cy.get('#city-events-bedges .bedge').contains(/^\s*31\s*$/).should('be.visible');

        // When it is removed by hand
        cy.get('#city-events-bedges .bedge').contains(/^\s*31\s*$/).click();
        cy.get('.mdc-dialog__content button').contains('A').click();
        cy.wait(700); // removing is ignored while the flip animation runs
        cy.get('.mdc-dialog__content button img[alt="Remove #31"]').click();
        cy.get('#city-events-bedges .bedge').contains(/^\s*31\s*$/).should('not.exist');

        // Then unlocking the class again doesn't bring it back
        cy.get('#character-SK').click();
        cy.get('#character-SK').click();
        cy.window().its('app.campaignData.sheet.city').should('not.have.property', '31', true);

        // And it can still be added by hand
        utilities.scrollTo('40%');
        cy.get('#city-events').parent().click();
        cy.get('[name="city-events"]').type('31');
        cy.get('.mdc-deprecated-list-item__text span').contains('31').click();
        utilities.closeModel();
        cy.get('#city-events-bedges .bedge').contains(/^\s*31\s*$/).should('be.visible');
        cy.window().its('app.campaignData.sheet.city').should('have.property', '31', true);
    });

    it('It adds the class events of a chosen Crimson Scales starting class', () => {
        utilities.enableGame('cs');
        utilities.switchGame('cs');
        cy.visit('/tracker/#/characters');
        utilities.openCharacter('Bombard');

        cy.window().then((win) => {
            const sheet = win.app.campaignData['sheet-cs'];
            expect(sheet.city).to.have.property('39', true);
            expect(sheet.road).to.have.property('39', true);
        });
    });

    it('It opens the character mat and flips it', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();

        cy.get('#character-art').click();
        cy.get('#character-mat img[src*="character-mats/gh/CH-front"]').should('exist');
        cy.get('#character-mat .inner').should('not.have.class', 'flipped');

        cy.get('#flip-character-mat').click();
        cy.get('#character-mat .inner').should('have.class', 'flipped');
    });

    it('It hides the character mat for characters without one', () => {
        utilities.enableGame('mp');
        cy.visit('/tracker/#/party');
        utilities.scrollTo('100%', true);
        cy.get('#character-SA').click();

        cy.visit('/tracker/#/characters');
        utilities.openCharacter('Satha');

        cy.get('input[name="name"]').should('have.value', 'Satha');
        cy.get('#character-art').should('not.exist');
    });

    it('It can change level, xp and gold', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();

        // LVL
        cy.contains('Lvl 2');
        cy.contains('45 XP');
        cy.get('input[aria-labelledby="level"]').clear({force: true}).type('2{enter}');
        cy.contains('Lvl 3');
        cy.contains('95 XP');

        // XP
        cy.get('input[aria-labelledby="xp"]').clear({force: true}).type('100{enter}');
        cy.contains('Level up when you\'re back in town!');

        // Gold
        cy.get('input[aria-labelledby="gold"]').clear({force: true}).type('20{enter}');
    });

    it('It can add items', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();

        // Show first 10 items by default, can add them without typing anything
        cy.get('input[name="items"]').click();
        cy.get('li').contains('Boots of Striding').click();
        utilities.closeModel();
        cy.get('#items-bedges').contains('Boots of Striding');

        // Search items by their name
        cy.get('input[name="items"]').click().type('Minor');
        cy.get('li').contains('Minor Healing Potion').click();
        utilities.closeModel();
        cy.get('#items-bedges').contains('Minor Healing Potion');

        // Search items by their id
        cy.get('input[name="items"]').click().clear().type('11{enter}');
        cy.get('li').contains('Poison Dagger').click();
        utilities.closeModel();
        cy.get('#items-bedges').contains('Poison Dagger');
    });

    it('It can check perks', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();
        utilities.scrollTo('0%');

        for (let i = 0; i <= 9; i++) {
            cy.get(`#perk-${i}-0`).click({scrollBehavior: false});
        }

        utilities.scrollTo('60%');
        cy.get('#open-modifier-deck').click({scrollBehavior: false});
        cy.contains('Attack Modifier Deck');

        utilities.assertCount('.mdc-dialog__content ul.grid li', 12);
    });

    it('It can check battle goals', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();

        for (let i = 1; i <= 3; i++) {
            cy.get(`#check${i}`).click({scrollBehavior: false});
        }
        cy.contains('You may select an additional perk!');
    });

    it('It can\'t add more items then there is stock', () => {
        // Campaign with Brute and Cragheart #001 Boots of Striding
        utilities.visitShared('/tracker/#/shared/1/local/N4Rozg5gFgtAjAIgFyjAFxASwL4BpwBmAxjAJwBsyqGO+YUwCAhgE5FSYBuApgCYDCUVkyJpuLMFTwJ2w0eICqAOwA2AeyIBrSSgQAhAErIQcXAn4AJY6YQBlAOrWzAFQCSTu-w8BZZ9bwgsowALADMABxE4XCkwTAEoXBxwXBw4TAARrxw5DAA7OThAAykBMFE5EwZecj6RmahRTHBTOR5MERMebwwwQBMRNwwTKVwMMXlTMHcGX3cYbWWCNJEmGgAnlQIiEgmZn0eoR7BHgCsHpS7NjVXZuEepB5wRU87e9sHt9tHX0lP579Lu84Ddgfdfo8vn0XlC3jY+p93n0fkiTlCAUigfDQfDwUjIe9Gv58JheMAAgAHTA2FhqJi8LZw-aHY5nC4eHF3B5PGHApkfJ4omx-X4Y4VYswgp544UE+G8+H8hEeZEqtFIsX7CUIPqcnUy-ZyhoKgIAV3JKyELBEYhYvQiUWa8USyVS6SyOXyhRKZQqVRujHY3C0OnJZggahUDKQRTMpNqhgQcbEAFtQ9tiQgVNweCpkDYlEwU9wEyxTWIkwgKeJtFsYQBtEBFAC6kuQjZbzKQHfwnYQPw7rYQaJ7TaHAMHZkuo77N0nCHBM6HkPnz3bY+kptN8aQw4d0VizqSvTdmWyuQKxVK5Uq1UrAA8Kcgipa5LaYI1mq12p1ur0BkMIwEGMEydNMszzD8gZQMGtYoNIEZRs+cbRuYVjJtwaaMpm2a5vmZiFsWizWtA3CsGglbViwcGMA2Y5tt2Ta9r2Q6fPOA5MfRw7rrGXETlx06cbOPFDouXErhuZhbju-ZNLE34dF0PT9IMwyjOMRSTOBcwLGYj7Ptg2BAA/characters');

        utilities.openCharacter('Spellweaver');

        cy.get('input[name="items"]').click();
        cy.get('li').contains('Boots of Striding').click().parent().parent().should('have.class', 'opacity-50');

        cy.get('#items-bedges').contains('Boots of Striding').should('not.exist');
    });

    it('It can track personal quests', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();
        utilities.scrollTo('60%');

        cy.get(`input[name="personal-quests"]`).type("510");
        cy.get('li').contains('#510 Seeker of Xorn').click();

        cy.get(`input[name="personal-quests"]`).should('not.exist');
        cy.contains('Complete three Crypt scenarios.');

        cy.get('img[alt="Seeker of Xorn"]').click();
        cy.get('h2').contains('Personal Quest #510');
        cy.get('.mdc-dialog--open .flip-card .inner').should('not.have.class', 'flipped');
        cy.get('.mdc-dialog--open .flip-card .front img').should('have.attr', 'src', '/img/cards/gh/quest/510.webp')
            .and($img => expect($img[0].naturalWidth).to.be.greaterThan(0));
        utilities.closeModel();

        cy.get('#pq-0-0').click();
        cy.get('button').contains('Remove #510');
        cy.get('p').contains('Unlocked').should('not.exist');
        cy.get('span').contains('Conclude Hidden Scenario');

        cy.get('#pq-0-1').click();
        cy.get('#pq-0-2').click();
        cy.get('span').contains('Conclude 52 Noxious Cellar');
        cy.get('span').contains('Conclude Hidden Scenario').should('not.exist');
        cy.get('#pq-0-2').click();
        cy.get('#pq-0-2').click();
        cy.get('#pq-1-0').click();
        cy.get('p').contains('Unlocked');
    });

    it('It pads stored personal quest progress to the quest data length', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();
        utilities.scrollTo('60%');
        cy.get(`input[name="personal-quests"]`).type("510");
        cy.get('li').contains('#510 Seeker of Xorn').click();
        cy.get('#pq-0-0').click();

        // Simulate progress stored before the quest gained checkboxes
        cy.window().then((window) => {
            const campaignData = JSON.parse(window.localStorage.getItem(window.app.campaignId));
            const characterKey = Object.keys(campaignData).find(key => key.startsWith('character-'));
            campaignData[characterKey].quest.progress[0] = [true];
            window.localStorage.setItem(window.app.campaignId, JSON.stringify(campaignData));
        });
        cy.reload();

        cy.get('#pq-0-0').should('be.checked');
        cy.get('#pq-0-1').should('not.be.checked');
        cy.get('#pq-0-2').should('not.be.checked');
    });

    it('It skips stored characters of an unknown class', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();

        // Simulate a class this version doesn't know, e.g. stored by a newer version
        let characterKey;
        cy.window().then((window) => {
            const campaignData = JSON.parse(window.localStorage.getItem(window.app.campaignId));
            characterKey = Object.keys(campaignData).find(key => key.startsWith('character-'));
            campaignData[characterKey].id = 'XX2';
            window.localStorage.setItem(window.app.campaignId, JSON.stringify(campaignData));
        });
        cy.reload();

        cy.get('input[name="name"]').should('have.value', 'Brute');
        cy.get('#desktop-character-menu').should('not.contain', 'Cragheart');

        // Storing the sheet keeps the unknown character for the version that knows it
        utilities.openCharacter('Spellweaver');
        cy.get('#desktop-character-menu').should('contain', 'Spellweaver');
        cy.window().then((window) => {
            const campaignData = JSON.parse(window.localStorage.getItem(window.app.campaignId));
            const uuid = characterKey.replace('character-', '');
            const sheet = Object.values(campaignData).find(value => value?.characters?.[uuid]);

            expect(sheet, 'sheet still lists the unknown character').to.exist;
            expect(campaignData[characterKey].id).to.equal('XX2');
        });
    });

    it('It can open solo scenario', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();
        utilities.scrollTo('60%');
        cy.get('span').contains('Stone Defense').click();

        cy.get('#scenario-content label').contains('Complete').click();
        utilities.closeModel();
    });

    it('It can draw a random personal quest', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();
        utilities.scrollTo('60%');

        cy.get('button').contains('Draw').click({scrollBehavior: false});

        cy.get(`input[name="personal-quests"]`).should('not.exist');
    });

    it('It can track retirements', () => {
        cy.visit('/tracker/#/characters');

        utilities.openCharacter();
        utilities.scrollTo('80%');

        let message = 'You may select an additional perk!';

        cy.get('p').contains(message).should('not.exist');

        cy.get(`input[aria-labelledby="level"]`).clear({force: true}).type('2{enter}');

        cy.get('p').contains(message).should('exist');

        cy.get(`input[aria-labelledby="retirements"]`).clear({force: true}).type('1{enter}');

        cy.get('p').contains(message).should('exist');

        cy.get('#perk-8-0').click({force: true});

        cy.get('p').contains(message).should('exist');

        cy.get('#perk-9-0').click({force: true});

        cy.get('p').contains(message).should('not.exist');
    });

    it('It stores the character sheet', () => {
        cy.visit('/tracker/#/characters');
        utilities.openCharacter();

        cy.get('input[name="name"]').clear().type("Test").blur();
        cy.get('li').contains('Test').should('be.visible');
        cy.get('input[aria-labelledby="level"]').clear({force: true}).type('2{enter}');
        cy.get('input[aria-labelledby="xp"]').clear({force: true}).type('50{enter}');
        cy.get('input[aria-labelledby="gold"]').clear({force: true}).type('50{enter}');
        cy.get('#perk-0-0').click({force: true});
        cy.get('input[name="items"]').click();
        cy.get('li').contains('Boots of Striding').click();
        utilities.closeModel();
        utilities.scrollTo('60%');
        cy.get('#check1').click({force: true});
        cy.get('#notes').type('Foo Bar');
        utilities.closeModel();
        cy.get(`input[name="personal-quests"]`).click();
        cy.get('li').contains('#510 Seeker of Xorn').click();
        cy.get('#pq-0-0').click();
        cy.get('input[aria-labelledby="retirements"]').clear({force: true}).type('2{enter}');

        cy.reload();

        cy.get('input[name="name"]').should('have.value', 'Test');
        cy.get('input[aria-labelledby="level"]').should('have.value', '2');
        cy.get('input[aria-labelledby="xp"]').should('have.value', '50');
        cy.get('input[aria-labelledby="gold"]').should('have.value', '50');
        cy.get('#check1').should('be.checked');
        cy.get('#perk-0-0').should('be.checked');
        cy.get('#notes').should('have.value', 'Foo Bar');
        cy.get('h3').contains('#510 Seeker of Xorn');
        cy.get('#pq-0-0').should('be.checked');
        cy.get('input[aria-labelledby="retirements"]').should('have.value', '2');
    });

    it('cant update characters in read only mode', () => {
        cy.visit('/tracker/#/characters');
        utilities.openCharacter();

        // Reordering is only offered with a mouse.
        cy.window().then((win) => win.app.hasMouse = true);
        const sortableDisabled = (disabled) => cy.get('#desktop-character-menu ul.space-y-6')
            .should(($list) => expect(!!$list[0].__draggable_component__._sortable.option('disabled')).to.eq(disabled));
        sortableDisabled(false);

        utilities.setReadOnly().then(() => {
            sortableDisabled(true);
            cy.get('input[name="name"]').should('be.disabled');
            cy.get('input[aria-labelledby="level"]').should('be.disabled');
            cy.get('input[aria-labelledby="xp"]').should('be.disabled');
            cy.get('input[aria-labelledby="gold"]').should('be.disabled');
            cy.get('#perk-0-0').should('be.disabled');
            cy.get('input[name="items"]').should('be.disabled');
            cy.get('#notes').should('be.disabled');
            cy.get('input[aria-labelledby="personal-quests"]').should('be.disabled');
            cy.get('input[aria-labelledby="retirements"]').should('be.disabled');
            cy.get('.items-to-add-dropdown').should('not.exist');
        });
    });

    it('It keeps a personal quest scenario unlocked when its goal is unchecked, and FH 65 locked until scenario 1', () => {
        utilities.enableGame('fh');
        utilities.switchGame('fh');
        cy.visit('/tracker/#/characters');

        utilities.openCharacter('Blinkblade');
        utilities.scrollTo('60%');
        cy.get(`input[name="personal-quests"]`).type('Aesther');
        cy.get('li').contains('Aesther Outpost').click();

        cy.get('#pq-0-0').click();
        utilities.scenarios().then((scenarios) => {
            expect(scenarios.firstWhere('id', 65).state).eq('required');
        });

        cy.get('#pq-0-0').click();
        utilities.scenarios().then((scenarios) => {
            expect(scenarios.firstWhere('id', 65).state).eq('required');
        });
    });

    it('It grants an additional perk after completing JotL scenario 3', () => {
        cy.visit('/tracker');
        utilities.switchGame('jotl');
        utilities.completeScenario(1);
        utilities.completeScenario(2);

        cy.visit('/tracker/#/characters');
        utilities.openCharacter('Red Guard');
        cy.contains('You may select an additional perk!').should('not.exist');

        cy.visit('/tracker');
        utilities.completeScenario(3);

        cy.visit('/tracker/#/characters');
        cy.contains('You may select an additional perk!');
        cy.get('#perk-0-0').click();
        cy.contains('You may select an additional perk!').should('not.exist');
    });

    it('It reloads once for a class icon of a removed build', () => {
        // Given a Cragheart, whose icon chunk is gone like after a deploy
        cy.visit('/tracker/#/characters');
        utilities.openCharacter();
        cy.intercept('**/js/CH-*.js', {forceNetworkError: true});
        cy.window().then((win) => win.sessionStorage.removeItem('reloadedForNewBuild'));
        // The chunk is in the HTTP cache by now, which the intercept doesn't see
        utilities.clearBrowserCache();
        let documents = 0;
        cy.then(() => cy.on('window:before:load', () => documents++));
        // Still missing after the reload: that error is reported instead of reloading again.
        cy.on('uncaught:exception', (error) => !/dynamically imported module|Importing a module script failed/.test(error.message));

        // When the page loads and shows the icon
        cy.reload();

        // Then it reloads once more for the new build, and then stays
        cy.wrap(null).should(() => expect(documents).to.eq(2));
        cy.wait(2000); // a third page load would follow the failed chunk within this time
        cy.wrap(null).should(() => expect(documents).to.eq(2));
    });

    it('It reloads once when several class icons fail at the same moment', () => {
        // Given a Brute and a Cragheart, whose icon chunks fail on this page load only
        cy.visit('/tracker/#/characters');
        utilities.openCharacter('Brute');
        utilities.openCharacter('Cragheart');
        cy.window().then((win) => win.sessionStorage.removeItem('reloadedForNewBuild'));
        // The chunk is in the HTTP cache by now, which the intercept doesn't see
        utilities.clearBrowserCache();
        let documents = 0;
        cy.then(() => cy.on('window:before:load', () => documents++));
        cy.intercept('**/js/{BR,CH}-*.js', (req) => documents < 2 ? req.destroy() : req.continue());

        // When the page loads and shows both icons
        cy.reload();

        // Then it reloads once, without an uncaught error (Cypress fails the test on one)
        cy.wrap(null).should(() => expect(documents).to.eq(2));
        cy.wait(2000);
        cy.wrap(null).should(() => expect(documents).to.eq(2));
    });

    it('It neither reloads nor reports a class icon and a page that fail offline, and loads both once back online', () => {
        // Given the tracker went offline, with the Brute icon and the items page unreachable
        // Earlier tests leave the chunks in the HTTP cache, which the intercept doesn't see
        utilities.clearBrowserCache();
        cy.visit('/tracker/#/characters');
        let offline = true;
        cy.intercept('**/js/{BR,Items}-*.js', (req) => offline ? req.destroy() : req.continue());
        cy.window().then((win) => {
            win.sessionStorage.removeItem('reloadedForNewBuild');
            win.notReloaded = true;
            Object.defineProperty(win.navigator, 'onLine', {get: () => !offline});
            cy.spy(win.console, 'error').as('consoleError');
        });

        // When the Brute icon is shown and the items page is opened
        cy.get('.items-to-add-dropdown').click();
        cy.contains('li.add-character', 'Brute').find('svg').should('not.exist');
        openPage('items');

        // Then the page says why it's missing, without a reload or an error
        cy.contains("This page can't be loaded offline. It opens once you're back online.");
        cy.wait(1000); // a reload would follow the failed chunks within this time
        cy.window().its('notReloaded').should('eq', true);
        cy.get('@consoleError').should('not.have.been.called');

        // And once back online it reloads once, and shows the page and the icon
        cy.then(() => offline = false);
        cy.window().then((win) => win.dispatchEvent(new win.Event('online')));
        cy.window().its('notReloaded').should('be.undefined');
        cy.window().then((win) => win.notReloaded = true);
        cy.get('#compare-items').should('exist');
        cy.window().then((win) => win.location.hash = '#/characters'); // the menu would cover the dropdown
        cy.get('.items-to-add-dropdown').click();
        cy.contains('li.add-character', 'Brute').find('svg').should('exist');
        cy.wait(1000);
        cy.window().its('notReloaded').should('eq', true);
    });

    it('It opens a page of a removed build after one reload', () => {
        // Given the items page, whose chunk is gone until the page is reloaded
        utilities.clearBrowserCache();
        cy.visit('/tracker/#/characters');
        cy.get('input[name="name"]').should('exist');
        cy.window().then((win) => win.sessionStorage.removeItem('reloadedForNewBuild'));
        let documents = 0;
        cy.then(() => cy.on('window:before:load', () => documents++));
        cy.intercept('**/js/Items-*.js', (req) => documents ? req.continue() : req.destroy());

        // When it is opened
        openPage('items');

        // Then it shows after one reload, without an uncaught error (Cypress fails the test on one)
        cy.get('#compare-items').should('exist');
        cy.location('hash').should('eq', '#/items');
        cy.wrap(null).should(() => expect(documents).to.eq(1));
    });

    it('It reports a page that still fails after the reload, and opens it once the player reloads', () => {
        // Given the items page keeps failing while online
        utilities.clearBrowserCache();
        cy.visit('/tracker/#/characters');
        cy.get('input[name="name"]').should('exist');
        let gone = true;
        let documents = 0;
        cy.intercept('**/js/Items-*.js', (req) => gone ? req.destroy() : req.continue());
        cy.window().then((win) => win.sessionStorage.removeItem('reloadedForNewBuild'));
        cy.then(() => cy.on('window:before:load', (win) => {
            documents++;
            cy.spy(win.console, 'error').as('consoleError');
        }));

        // When it is opened, and fails again after the reload
        openPage('items');

        // Then the player is told, and the error goes to the handler that Sentry wraps
        cy.contains('.toast', "This page couldn't be loaded. Check your connection and reload the app.");
        const failure = Cypress.sinon.match.has('message', Cypress.sinon.match('dynamically imported module'));
        cy.get('@consoleError').should('have.been.calledOnceWith', failure, 'router');

        // And a click on its link from another page reports it too, and stays there
        openPage('characters');
        cy.get('input[name="name"]').should('have.value', 'Brute');
        openPage('items');
        cy.get('@consoleError').should('have.been.calledTwice').and('always.have.been.calledWith', failure, 'router');
        cy.location('hash').should('eq', '#/characters').then(() => gone = false);

        // And it opens once it can be loaded and the player reloads (the browser remembers the failed import until then)
        cy.wrap(null).should(() => expect(documents).to.eq(1));
        cy.reload();
        openPage('items');
        cy.get('#compare-items').should('exist');
    });

    it('It keeps the links working when the first page fails to load offline', () => {
        // Given the items page is unreachable
        utilities.clearBrowserCache();
        cy.intercept('**/js/Items-*.js', (req) => req.destroy());

        // When the tracker starts offline on that page, and another one is opened
        cy.visit('/tracker/#/items', {
            onBeforeLoad: (win) => Object.defineProperty(win.navigator, 'onLine', {get: () => false}),
        });
        cy.contains("This page can't be loaded offline. It opens once you're back online.");
        openPage('characters');

        // Then that page shows, and going back works too
        cy.get('input[name="name"]').should('have.value', 'Brute');
        cy.go('back');
        cy.contains("This page can't be loaded offline. It opens once you're back online.");
    });

    it('It keeps rendering when switching game on the characters page', () => {
        cy.visit('/tracker/#/characters');
        cy.get('input[name="name"]').should('have.value', 'Brute');

        // Cypress fails the test on the uncaught rejection a missing name field ref used to cause
        utilities.switchGame('jotl', false);

        cy.get('input[name="name"]').should('exist');
        cy.contains('Perks');
    });

    it('It lets the page scroll again when it is left with a modal open', () => {
        // Given the retire modal of a character is open
        cy.visit('/tracker/#/characters');
        utilities.openCharacter();
        cy.get('button').contains('Retire').click();
        cy.get('.mdc-dialog.mdc-dialog--open').should('exist');
        cy.get('body').should('have.class', 'mdc-dialog-scroll-lock');

        // When the page is left, as the back button does
        cy.window().then(win => win.app.$router.push('/info'));

        // Then the scroll lock is gone with the modal
        cy.location('hash').should('eq', '#/info');
        cy.get('body').should('not.have.class', 'mdc-dialog-scroll-lock');
    });

    it('It rolls back the gold, xp, level and retirements of a character, also after a switch', () => {
        // Given the Brute, selected again after another character
        cy.visit('/tracker/#/characters');
        utilities.openCharacter('Brute');
        utilities.openCharacter('Cragheart');
        cy.get('#desktop-character-menu').contains('Brute').click();

        [['gold', 'Gold', '30', '50'], ['xp', 'XP', '10', '45'], ['level', 'Level', '2', '3'], ['retirements', 'Retirement counter', '1', '2']].forEach(([id, title, first, second]) => {
            // When the value is changed twice and rolled back
            // Forced: the + and - buttons cover the middle of the narrow level field
            cy.get(`input[aria-labelledby="${id}"]`).clear({force: true}).type(`${first}{enter}`).clear({force: true}).type(`${second}{enter}`);
            cy.get(`input[aria-labelledby="${id}"]`).should('have.value', second);
            cy.contains('h2', new RegExp(`^${title}$`)).next().contains('replay').should('be.visible').click();

            // Then the value before it is back, also in the stored campaign
            cy.get(`input[aria-labelledby="${id}"]`).should('have.value', first);
            cy.window().should(win => {
                const brute = Object.entries(JSON.parse(win.localStorage.getItem('local'))).find(([key, value]) => key.startsWith('character-') && value?.id === 'BR')[1];
                expect(brute[id]).to.equal(Number(first));
            });
        });
    });

    it('It has no level or retirements of the previous character to roll back to after a switch', () => {
        // Given a level 2 Brute, and a level 4 Cragheart with 3 retirements that is selected
        cy.visit('/tracker/#/characters');
        utilities.openCharacter('Brute');
        cy.get('input[aria-labelledby="level"]').clear({force: true}).type('2{enter}');
        utilities.openCharacter('Cragheart');
        cy.get('input[aria-labelledby="level"]').clear({force: true}).type('4{enter}');
        cy.get('input[aria-labelledby="retirements"]').clear({force: true}).type('3{enter}');
        cy.contains('h2', /^Level$/).next().should('contain.text', 'replay');
        cy.contains('h2', 'Retirement counter').next().should('contain.text', 'replay');

        // When the Brute is selected
        cy.get('#desktop-character-menu').contains('Brute').click();
        cy.get('input[aria-labelledby="level"]').should('have.value', '2');

        // Then there is nothing to roll back
        cy.contains('h2', /^Level$/).next().should('not.contain.text', 'replay');
        cy.contains('h2', 'Retirement counter').next().should('not.contain.text', 'replay');
    });

    it('It turns the personal quest card to its front when its images fail to load', () => {
        // Given a personal quest whose card images can't be loaded, as when offline
        cy.intercept('**/img/cards/**', {forceNetworkError: true});
        cy.visit('/tracker/#/characters');
        cy.window().its('app.scenarios').should('exist');

        // When its card is opened
        cy.window().then(win => win.app.$bus.$emit('open-default-card', {id: 'Q-510', game: 'gh', images: ['/img/cards/gh/quest/510.jpg']}));

        // Then the front shows, with the quest as its text
        cy.get('.mdc-dialog--open .flip-card .inner').should('exist').and('not.have.class', 'flipped');
    });
});
