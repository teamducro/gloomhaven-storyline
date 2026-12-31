import utilities from "../utilities";

// Adds to the local campaign and reloads it
function addCampaignData(data) {
    cy.window().then((win) => {
        const campaign = JSON.parse(win.localStorage.getItem('local') || '{}');
        win.localStorage.setItem('local', JSON.stringify({...campaign, ...data}));
    });
    cy.reload();
}

describe('Storyline', () => {

    it('It switches between landscape and portrait', () => {
        cy.visit('/tracker');

        cy.get('.landscape').should(($node) => {
            expect($node.length).to.be.greaterThan(4);
        });

        cy.get('.portrait').should(($node) => {
            expect($node).to.have.length(0);
        });

        cy.viewport(500, 800);

        cy.get('.landscape').should(($node) => {
            expect($node).to.have.length(0);
        });

        cy.get('.portrait').should(($node) => {
            expect($node.length).to.be.greaterThan(4);
        });
    });

    it('It survives a pinch that starts with both fingers on the same point, and zooms with the next one', () => {
        // Given
        cy.visit('/tracker');
        cy.get('#storyline .svg-pan-zoom_viewport').should('exist');
        const pinch = (type, distance) => cy.get('#storyline').then(([target]) => {
            const touches = [0, 1].map(identifier => ({identifier, target, clientX: 300 + identifier * distance, clientY: 300}));
            const down = type === 'touchend' ? [] : touches;
            cy.wrap(target).trigger(type, {touches: down, targetTouches: down, changedTouches: touches, force: true});
        });

        // When the fingers start together, move apart, meet again and move apart
        pinch('touchstart', 0);
        pinch('touchmove', 50);
        pinch('touchmove', 0);
        pinch('touchmove', 80);
        pinch('touchend', 80);

        // Then a normal pinch to twice the distance doubles the zoom (an uncaught error fails the test)
        cy.get('#storyline .svg-pan-zoom_viewport').then(([viewport]) => {
            const before = viewport.getCTM().a;
            pinch('touchstart', 50);
            pinch('touchmove', 100);
            cy.wrap(null).should(() => expect(viewport.getCTM().a).to.be.closeTo(before * 2, 0.001));
            pinch('touchend', 100);

            // And a pinch whose first move brings the fingers together still counts from that zoom
            pinch('touchstart', 50);
            pinch('touchmove', 0);
            pinch('touchmove', 75);
            cy.wrap(null).should(() => expect(viewport.getCTM().a).to.be.closeTo(before * 3, 0.001));
        });
    });

    it('It can incomplete a scenario', () => {
        cy.visit('/tracker');
        cy.get('#chapter1').should(($chapter) => {
            expect($chapter).css('display', 'inline');
        });
        utilities.isNodeVisible(1);
        utilities.isNodeHidden(2);

        utilities.completeScenario(1);

        utilities.isNodeVisible(2);

        utilities.incompleteScenario(1);

        utilities.isNodeHidden(2);
    });

    it('It cant complete scenarios in read only mode', () => {
        cy.visit('/tracker');

        utilities.setReadOnly().then(() => {
            utilities.completeScenario(1);

            utilities.isNodeHidden(2);
        });
    });

    it('It reveals chapters', () => {
        let alerted = false;
        cy.on('window:alert', message => alerted = message);

        cy.visit('/tracker?states=1_c-2_c');

        cy.window().then((window) => {
            expect(alerted.includes('deprecated')).to.be.true;
        });

        cy.get('#chapter1').should(($chapter) => {
            expect($chapter).css('display', 'inline');
        });

        cy.get('#chapter2').should(($chapter) => {
            expect($chapter).css('display', 'none');
        });

        utilities.completeScenario(3);

        cy.get('#chapter1, #chapter2').should(($chapter) => {
            expect($chapter).css('display', 'inline');
        });
    });

    it('It translates the personal quest requirement of a scenario', () => {
        cy.visit('/tracker?states=52_i', {
            onBeforeLoad: (window) => window.localStorage.setItem('lang', '"de"')
        });

        // German is lazy-loaded; open the modal only once it is active.
        cy.get('html').should('have.attr', 'lang', 'de');
        utilities.openScenario(52);
        cy.get('#scenario-content').contains('Persönliche Quest „Suche nach Xorn“');
        utilities.closeModel();
    });

    it('It moves a saved Portuguese preference to Brazilian Portuguese once', () => {
        cy.visit('/tracker', {
            onBeforeLoad: (window) => window.localStorage.setItem('lang', '"pt"')
        });

        cy.get('html').should('have.attr', 'lang', 'pt-BR');
        cy.window().its('localStorage.lang').should('eq', '"br"');
    });

    it('It keeps European Portuguese once the preference was migrated', () => {
        cy.visit('/tracker', {
            onBeforeLoad: (window) => {
                window.localStorage.setItem('lang', '"pt"');
                window.localStorage.setItem('ptSplit', 'true');
            }
        });

        cy.get('html').should('have.attr', 'lang', 'pt');
    });

    it('It unlocks required scenarios', () => {
        cy.visit('/tracker?states=1_c-2_c-3_c-8_c');

        utilities.isNodeRequired(7);
        utilities.isNodeBlocked(9);
        utilities.openScenario(9);
        cy.get('#complete').should(($radio) => {
            expect($radio).attr('disabled', 'disabled');
        });
        utilities.closeModel();

        utilities.openScenario(7);
        cy.get('#complete').should(($radio) => {
            expect($radio).attr('disabled', 'disabled');
        });
        utilities.closeModel();

        utilities.completeScenario(14);

        utilities.isNodeVisible(7);
        cy.get('#node7 .required').should(($radio) => {
            expect($radio).css('display', 'none');
        });

        utilities.openScenario(7);
        cy.get('#complete')
            .should('not.have.attr', 'disabled');
        utilities.closeModel();
    });

    it('It unlocks required side scenarios', () => {
        cy.visit('/tracker?states=1_c-2_c-4_c-6_c-7_c-8_c-14_c-20_c-18_c-64_i');

        utilities.isNodeRequired(64);
        utilities.openScenario(64);
        cy.get('#complete').should(($radio) => {
            expect($radio).attr('disabled', 'disabled');
        });
        utilities.closeModel();

        utilities.completeScenario(43);

        utilities.isNodeVisible(64);
        cy.get('#node64 .required').should(($radio) => {
            expect($radio).css('display', 'none');
        });

        utilities.openScenario(64);
        cy.get('#complete')
            .should('not.have.attr', 'disabled');
        utilities.closeModel();
    });

    it('It can share side scenarios', () => {
        cy.visit('/tracker');

        cy.get('#node52.opacity-50').should(($node) => {
            expect($node).to.have.length(1);
        });

        cy.visit('/tracker?states=52_i');

        utilities.isNodeVisible(52);
        cy.get('#node52.opacity-50').should(($node) => {
            expect($node).to.have.length(0);
        });

        utilities.openScenario(52);
        cy.get('#scenario-content').contains('Requirements:');
        cy.get('#scenario-content').contains('“Seeker of Xorn” personal quest');
        utilities.closeModel();
    });

    it('It can open a scenario via url', () => {
        cy.visit('/tracker/#/story/1');

        cy.get('#scenario-title').contains('#1 Black Barrow');
    });

    it('It shows summaries', () => {
        cy.visit('/tracker');

        utilities.openScenario(1);
        cy.contains('a', 'Virtual Board').should('have.attr', 'href')
            .and('match', /\?scenario=1&lockScenario=1/);

        cy.get('#scenario-content').contains('Preceding events');
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('#scenario-content').contains('Summary').click();
        cy.get('#scenario-content').contains('Jekserah');

        utilities.closeModel();
    });

    it('It opens FC', () => {
        cy.visit('/tracker');

        utilities.switchGame('fc');

        cy.get('#chapter20').contains('Diviner');
        utilities.isNodeIncomplete(96);
        utilities.completeScenario(96);
        utilities.isNodeComplete(96);
        utilities.isNodeIncomplete(97);

        utilities.scenarios().then((scenarios) => {
            expect(scenarios.firstWhere('id', 115).compatibleWithVirtualBoard()).eq(true);
            expect(scenarios.firstWhere('id', 117).compatibleWithVirtualBoard()).eq(false);
        });
    });

    it('It shows FH summaries', () => {
        cy.visit('/tracker');

        utilities.switchGame('fh');

        cy.window().then((win) => {
            [36, 37].forEach((id) => {
                expect(win.app.$t('scenarios.fh-' + id + '.rewards').join()).contains('Converging Lenses');
            });
        });

        utilities.openScenario(1);

        cy.get('#scenario-content').contains('Preceding events');
        cy.get('#scenario-content label').contains('Complete').click();
        cy.contains('How many City Guards').parents('.mdc-dialog__surface').within(() => {
            cy.get('input[type="radio"]').first().check({force: true});
            cy.contains('button', /choose/i).click();
        });
        cy.get('#scenario-content').contains('Summary').click();
        cy.get('#scenario-content').contains('White Oak');
        cy.get('#scenario-content').contains('Mayor Satha');

        utilities.closeModel();
    });

    it('It shows the FH summary stage for a scenario unlocked after its puzzle', () => {
        cy.visit('/tracker');
        utilities.switchGame('fh');
        utilities.setScenarios('61_c');

        utilities.openScenario(62);
        cy.get('#scenario-content').contains('Preceding events').click();
        cy.get('#scenario-content').contains('Moonshard');
        cy.get('#scenario-content').contains('Crain and Terra started working').should('not.exist');

        cy.get('#scenario-content label').contains('Incomplete').click();
        cy.get('#scenario-content').contains('Crain and Terra started working');

        utilities.closeModel();
    });

    it('It requires the boat and six Coral Crown Shards for FH 60', () => {
        // Boat built, scenarios 7, 14, 34, 42 and 53 completed (five shards), 41 unlocked
        utilities.visitShared('/tracker#/shared/1/local/N4RozgZgFgtADAIgFzAQJwIYDsAmB7AWwH0BLAFwFNiy0KMwBXW5EOAGnDJAGMBfDyLACMyUAAduQtumz5i5KkRp1GzJKwFc+A6DABMcEShm5CpStVr0mFFu04gS-cLoN7RJuecXLrajQ5OOrAGAMwemKbyFkpWqrbq9mBcQS4hcAAsEbJmCpYqNnaajs6C+nAArNlR3vl+CQHJJcHlAGzVXnmxBf5JKfwIeABuFGgANhgAnjC6AIIeWBgECQgAQngYZAjSYrRgFFhb6kKlrh25Mb7xRQ7aaTDhxpGdl3GFicUARgPDoxPTugA6h5dhR9ocWCcWlkUDwoAhWmwAOxsAAc2xAEiknguPjevWKdzK7SeOWieJ6DT6PFOsCR53JdWuH1utJg6NJNS6V3ejS0zgwAGFhQBlUQgDAAdxAUh4eAqHDGrDZQkeqGeuKZvOpqTKQhh6rJtW69RuTTuQtF7lhUplHG4eFlSrgAsFIrFNulsodTuVLT01sNXNelLN-Okv3GUxmsAAGiC9gcjjKVVVOS8KaaWeaVSSgxmtQTAmy9GqcYyTcy+TT-Qby8aeUWcy1QnWNRXG1TCa7RWqJV77Y7FX77qEy+2G-iu6zpNwlmIMCQAOZYGMeDBobhQEgjHCCqAbjDcShoMCiAafDZHVBGO0Ia13x53mF3tN3kl3+nHaQcu8ATkhaQhEQb8ECEW9sSEB9IKfSCX3YMC3wQoQP2Qr8NDA39kIAxIBjnMYDhwDcPElCgKAAa2QBD9mPEg8CwM9jDTABtUI9AAOlCABdICQOYoRUVCTi2D0IR2IyHj7z4qC-04yS9BYgShO46RQmkwS5OkDJ1IydihEk1ppNCJF2L0LjeDwg9MGPUYAFUsDGPBuHIxjUAAEQAMUAtZVm81YADlvLc4FQNWAB5byAHEAFE-IAJSKBBBQACUSkUQowgAVABJNLBUSgBZTLErcj0MOigAZNLfI+BB3TSgBpRL-LKhCRVsxLVli2qAEUCsSgAFVLatWYrarchLariyKSv62rkrGjCADUMoQ2Z5hGuaMNWJrasFGa9sWhCPN2jDkoGxLkoi2qKo62qCq83qNowuKtrai7apFI7pGyx6MIGgBNNLhqy56EIG-LPrcxKPL+hDkqWwruowtzvqSyaMJFMHpGS7Gkrx2ZAtw+0D2ASyKGc1yEBAjDbwQh8EKfBD4OkJDpFQ6R0IQrDpBw2maeQumgIZoCmaAlnEMSlCpa5oCebAvn6YF6RRMSgM1bF+8JYUtWOfvWX73lvRFdU5WEFCIXzZF83NdbRLQjZ829eM+35dCE2EG0xKMktjJrYyTWMngvC0DwMAwEipYKGyiwqaXeFjGAtXHaRa3gMd4CPfA1CBgAKzwMgxnPWdXIs2dQ-DyPlhjqgwGixZPgInBEpIBixBITAyDorAqI4EgcFQPRtYNi37YNjIDYqS2KmtipNYqCWKkdio9YqSf5YqD3DMS1pLdaa3Wk11oJdaR3Wj11oDdaeXWg9pEzaRS3U8SpFNaRCWkRTvWkQNpF5aRD2qIzaoktqia2glEqoglqiR2qI9aogNqieWqIPZ-jNn+S2f5rZ-k1n+CWf5HZ-j1n+A2f55Z-iznAM2wFLbATTnATWwEJbpylnAPWwEDbAXlpnKWSdargVoVBXhjD9S8IztLfhQhOECV4VnS+Utr4KKzvfGWtDn78NfjLZhn8ZbsJ-jLbhACpZAOMbQsBxjGFQOMRnOBxjOFIOMVnNBUsMEuLTjglxzCCEuPYSQlx3CKFqyoUEy2bggmawMNrSoQS9YGANgYI2cAPaiTNqJUJQjaqiQiaIzJQhHaiViVItWMjcnJIMGrVWmT1ZVIiUPCp+S9CxL0PEvQRtjYa1SaPTJbENYRLtt0-JoRYku26Ubd2asvaZJ9hM62Q8IlB28kPfJGRYkZCNhkZJFRUlT2TrMueydtZL2TrEteycjab11qk3eutZmH11sHaQBA8CYAIr3BAYhRguQ8HxAIcBJJGGYr8+SyBAX2D+apEFQKtKQrBZJFiUKEQwskl+UFkkOSoucO3bEtBuAkA+aXaQew8BMG4GCYuCAwCksWGgOiFUKAjCLkgaieAxg4BIKMRi1EGAEGWGgMKDAyBiDDteMCizvKwWhaBN82IPzYnQtiX82I+aQRppBCCwtvKqk1S+SC0qgKyqAvKuWmrlUq1VSrUJsz5nJ11mreJRsPZqXtpbHptUxz2wlg7e2zsR5uw9pMjC0zap+29oHCWGRHYrO9uPeWGzEpbPjdPWe89F7L1XuveNW8zbXNqvvHeR8T5IQGIwHlow4obGbonMVoEJWe28nqxFoEjUIEVbzTV5qwLqrAtBUW2rNUNokXeIpoESlDtNVJRZlqNYTJtZk2J9q1aOrNl0jCrrV2209Y7IZY9Xb239WbINgb-Zhu9pGvWE9vaxo9gm2qOzb0MwGGQAuGAxhuQoBAA4+xe4gAYGTaQkpW4nn5YK4VHgu09vNt5HVrNvIGoQM21tCBx18KHV2jJQ7a05KHQOuDw6h2IaEOO8poFKkYWqWR61mT8nzrVg6+2y6XXW3dW6zd3qd1ur9d7A9vtj3e3DWe6Nl7vbXrNnejCM940pvjWm+NGbb1Zp3nvA+Bad5nwvlfG+d8H5P2tpo2q78X5fxfr-f+gDgF0wGABw4ZaK1gerY+KD9bYPeQQ95ZDHbwKaog1qkd0HJYjtw820dkEiMdtI-TK1M6qO2syQuzJS7nX2yYxu+2W6fW7rdfu72PHQ18dPd7c9MbhN2DLvcEN6ZNSVm1N2Dglo3QGn7HaOUvoXQRhGFGAEsAABaCYwRJkhGyONFWOxTjDDWe4N78yVc7GN74LR9nDcnKGbM4YJTCjdGmUAtpvRDhAM6Nk29FvclGyt9AFAACODAO4UGbiqIwU2RvLb5Gdy713bstAyQ9pbWZqxElcCBL7x2nvUj+7ALpgOQw-ZB4N+79YgdQ+KE4XgQA/story/fh');

        utilities.scenarios().then((scenarios) => {
            expect(scenarios.firstWhere('id', 60).state).eq('required');
        });

        utilities.completeScenario(41);

        utilities.scenarios().then((scenarios) => {
            expect(scenarios.firstWhere('id', 60).state).eq('incomplete');
        });
    });

    it('It hides the virtual board in games it does not support', () => {
        cy.visit('/tracker/#/settings');
        cy.get('#integrations').contains('Virtual Board (Gloomhaven and Forgotten Circles only)');

        cy.visit('/tracker');

        utilities.switchGame('jotl');
        utilities.openScenario(1);
        cy.get('#scenario-content').should('be.visible');
        cy.contains('a', 'Virtual Board').should('not.exist');
        utilities.closeModel();

        cy.visit('/tracker/#/settings');
        cy.get('#ghs-integration').should('exist');
        cy.get('#virtual-board-integration').should('not.exist');
    });

    it('It shows JotL summaries', () => {
        cy.visit('/tracker');

        utilities.switchGame('jotl');

        cy.get('#chapter4').contains('Characters');
        utilities.isNodeIncomplete(1);
        utilities.completeScenario(1);
        utilities.isNodeComplete(1);
        utilities.isNodeIncomplete(2);
        utilities.openScenario(2);

        cy.get('#scenario-content').contains('Preceding events');
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('#scenario-content').contains('Summary').click();
        cy.get('#scenario-content').contains('The Missing Blacksmith');
        cy.get('#scenario-content').contains('Roland');

        utilities.closeModel();
    });

    it('It renders GH and FC scenarios correctly', () => {
        utilities.visitShared('/tracker#/shared/1/local/N4Rohg5gwgSgRALlGAzgbTgcVgWTgXQF8AacCAQRgBVFl0tK5iGomH5nNzXPHef2bLgK4cWQvuN5jhEmdzkSRk2dKWL+BEuAAKAMQDKtcAHcQARlIBjAPaWQAGxAAGbWB0ApHcbBn7t+ydXUncAEQAhHz9rO1Igt0wqHD0oixjAlzcdclCAUVT-WMdMkMSdfKRTNJAAuJLdA1ZK32ra4uDwRJgAOQL0uo6wWWbomqL40sYRlxjnOvME8hppwoBWAdIAWzB69yp4Ff72rKoANSbkUbaJ3SpQi6rCjMH9B5angazyAEk+seeElRcqE-tddjoqAZTqDxuCzstLq1YS87gjHkcbnsqGj3hjwTByDCASFsnciZ9JlQAEzk46lM4pQ7-CmdADqkSZYMGmFyAHk3lcbABmFlDPlQGmc5EJcVC2mYnm8zDy3ZcKhyqXE25UXqa0WJUKEvV0kAoAAWoCsZrAwDgzkQaTg5gdljgksdGsdABYXcxVr64AA2AMAdgDAA4AwBOAPme0IR3mZ0J13md2pz2pn0p5jmf05p3BgvmMMpkhwKwASwALgBPWhOgPp5iZ5jZx35x1Fx2lx2Rgsx4vxxPJxPNp2tp3t1Od1Pd1O91P9xODx1U4euqmjzfjqmTqnT5hU2dH+dHxdH5eb1euoUblujuZwIXup9Cz1v9tvztv7tv3tvsub6rk+XrDqBj5tq+bYfm2X5tj+bZ-m2AFtkBbYgX64F+pBcCrNBeGwXh8F4YheHIXhqF4eheGYUG2FBrhgYEYGRGBiRgZkYGFGBlRgY0YGdEhgxIa4SGBEhkRIYkSGZEhhRIZUSGNEhnR4YMeGuHhgR4ZEeGJHhmR4YUeGVHhjR4Z0VG4HaAAJsxcwgJWtm2tufoBkKN5tm5cBelefrjqsXlBmecDCaGYkSVJMlyQpSkqWpGlaTpekGUZJlmRZVn3nAUa4VGBFRkRUYkVGZFRhRUZUVGNFRsFcYMXGuFxgRcZEXGJFxmRcYUXGVFxjRcZ0UmOVJs1aaxuY7XmJ1eYOk+Sa9SW825uYg3mMN64rU6W7bWm45pu1B57ceJ29VS-VUoNVLDXesZCs1L73ZOU2dUK3VCr1Qr9UKg2eXtYEA81XqtV67Vep1XrdV6vVev1fkA8NqyNaszX4Xtqwvash5OqsJ6471qwXrj-m4-VgaNYGPnmMxe2sbG7Hbd0YC6hY2gAA6VlTpAAE55swPM2GAtkNj546Tjj+OhcTpP1aN1MHS9ONzcWoXLcWpMbU2OW7QWVK7vuOOnXroUXU2pM3R5OUPdtT0Jm+RFCiR722xR322zR-3222DFerhIPbWDgckVDgcUXDgc0V6dHI9tqNxwRmNxyReNxxRRNxzRQXbRTOdMSxbEcVxPF8QJakpfN2gAK62qNTYeQGks59tMuVycKqOdsbMkgAEgYFSIh87RbDsCwkuEHKD3inej4sVDZlPzImkMSz5ovXJZAYBzr8iI-d7orJGNMjm2I5QR79yuAdycOhH4iJ82GfMwgF3LzkDgOJmA-T8z+C9wd3vMenRsTeGNAqAA0t8UBO8vSih0AKJEWohiQJ0JKHeSDMAoI1Og-UKCF7oiXpiHQmAQRgL-gPAhG9e7QModKEkORr6lGyDCKk+pshoNoRggwn9EEshQBAM0ABaZMoAUDVhqKQasGAwxEFIPwoRHCxE1G0PIwR2DTTiKsJIjAnEtByIEYI-BSitEgCkc+SMSE9GmgMWvDREjTEYB9JeKxqiiyiM0dovC9pZHWKEaWdxyj9FCP7AEkxZj44+NUYOAJAAjFRBi4zGGMZ4pMLiEnqKtPzOxYSMCJMiQkoxHiHFumDPkoRKtQnxPKW47JKS0nlP8bU4pol6nCJCU0sx9MynCOiR03JMiqmCK2pUYxgzdahJSf6bp+sklFLMbtaZ6jknFP+swcSrTjojLmdI7xYzbHsysHAWyPNIA2AAHZQDNDYSsVgACmzo5HbOohsmpyzOmlLGY00ZQShntLeRgJ60zen-N8s6bpd0tmBN8WokRfSgwxnBYozRgz3zGAOUck5EBzmXOuXch52SUWFJADEzxe5Wku0hXEn5n1ZnEpRV8p50cmDR3BX8p5ltwXAqeZJVpgNIU5N8gMn5ftaUCuOt0gOlLBlB35Z4l2EqiVWGla8xlkYJUMvsWYtabAM4SrZZqnRPpunx1lcU1YHyfno35YMpO1rLWKptRqgVcojw0mNfqpVPyqaisGbTU14SEW+qWU8ia3TGb+owIGr1tjvnQu4qKlJwYWwWrjU6lJRrfUerlXKMNXKoWqPChGoMrSWl2uhesstBbg35oMdJBNxStrdPkvWsxskS1OsGcpH1PzNItp0WqwZ2k0VWFYXC2m3TdLduhfpPtvk3WDJKlOqJMbkU-NSZCs0nipkqIAGZWEERVWdeVWmWVnVNNgQdzwnv1WaQdGrb09pVSAB90Kiq0pfVE2FsaolIqcru-dVUl17oPe0q0TpnCsLakwEABz7AgtUi44DdVjBgY6sQLq0GDmjpBWVRD+6GrDrg9ypNcBDJ4eEc4L9Ty32ROAy1Wdik2DGXI1BotvbaP4ecIqzxpkWPOBXQa0jLrSMDrkXR5wT6P3ifvf+ij7SDkigJWJzjeaBXqTYIujjwjEmVEyTNR5gmZ1abGoRgzan53Ke0w6yzSZq2etNHRipcLD3dOsrSysg74wBI85a1TvqvN2J89C1OkKguqPXGguAJyzm2RsJsAA+jWW5CXqw81uagKuaWVqBbGc4bBUWwAxbi4l6syX4upfSygTLtzstKLCwY9cC8CtFYS0llLaWMtZe9jln56417Ndi610r7XKvVdq+I+rCiJMNmi4NkrZWKudZq91uruX-EDeK218rHWqtdefqt3rzgQkbaGwtnbY2VsTdy9Ek782RtLfG3+3rOnbSzc28N7bo29uOQO9CrcIjbtbcW7t5b+2rvPci290792QePcm0M89SBAcfeBxdsHT2-szRm4VubQPzvfYM-Drc-Wod3c+w9y7GPws02xy1snqOCc9cx+t0neOvug5++DzHx3Wco-xxzwnhBCBAA/story');
        let expectedData = JSON.parse('{"achievementgroup-CR":{"achievements":["GCRM"]},"achievementgroup-ART":{"achievements":["GAR","GAC","GAR","GAC","GAR","GAC","GAR","GAC","GAR","GAC","GAR","GAC","GAR","GAC","GAR","GAC","GAR","GAC","GAR","GAC","GAR","GAC","GAR","GAC"]},"achievement-PFS":{"awarded":true,"count":1,"lost":false},"achievement-PJP":{"awarded":true,"count":1,"lost":false},"achievement-PDB":{"awarded":true,"count":1,"lost":false},"achievement-GTMF":{"awarded":true,"count":1,"lost":false},"achievement-PADE":{"awarded":true,"count":1,"lost":false},"achievement-GTPE":{"awarded":true,"count":1,"lost":false},"achievement-PSC":{"awarded":true,"count":1,"lost":false},"achievement-GTRN":{"awarded":true,"count":1,"lost":false},"achievement-GAC":{"awarded":true,"count":1,"lost":false},"achievement-GAR":{"awarded":false,"count":0,"lost":true},"achievement-GAT":{"awarded":true,"count":5,"lost":false,"manual_awarded":false},"achievement-PTR":{"awarded":true,"count":1,"lost":false},"achievement-PTVC":{"awarded":true,"count":1,"lost":false},"achievement-PTDC":{"awarded":true,"count":1,"lost":false},"achievement-PFC":{"awarded":true,"count":1,"lost":false},"achievement-PAI":{"awarded":true,"count":1,"lost":false},"achievement-GTED":{"awarded":true,"count":1,"lost":false},"achievement-PTSV":{"awarded":true,"count":1,"lost":false},"achievement-PTVT":{"awarded":true,"count":1,"lost":false},"achievement-PTDT":{"awarded":true,"count":1,"lost":false},"achievement-PTTT":{"awarded":true,"count":1,"lost":false},"achievement-PRA":{"awarded":true,"count":1,"lost":false},"achievement-PATD":{"awarded":true,"count":1,"lost":false},"achievement-GAT2":{"awarded":true,"count":1,"lost":false},"achievement-GTVF":{"awarded":true,"count":1,"lost":false},"achievement-GWB":{"awarded":true,"count":1,"lost":false},"achievement-GEOC":{"awarded":true,"count":3,"lost":false},"achievement-GEOC2":{"awarded":true,"count":1,"lost":false},"achievement-GEOC3":{"awarded":true,"count":1,"lost":false},"achievement-GEOG":{"awarded":true,"count":1,"lost":false},"achievement-GAT3":{"awarded":true,"count":1,"lost":false},"achievement-PTTN":{"awarded":true,"count":1,"lost":false},"achievement-GTDA":{"awarded":true,"count":1,"lost":false},"sheet":{"archivedCharacters":{},"characterUnlocks":{"BR":true,"CH":true,"SW":true,"TI":true,"SC":true,"MT":true,"DS":true,"EL":true,"SB":true,"SS":true,"SK":true,"NS":true,"SU":true,"BE":true,"QM":true,"PH":true,"BT":true,"DR":true},"characters":{},"city":{"1":true,"2":true,"3":true,"4":true,"5":true,"6":true,"7":true,"8":true,"9":true,"10":true,"11":true,"12":true,"13":true,"14":true,"15":true,"16":true,"17":true,"18":true,"19":true,"20":true,"21":true,"22":true,"23":true,"24":true,"25":true,"26":true,"27":true,"28":true,"29":true,"30":true},"donations":620,"itemDesigns":{"1":true,"5":true,"19":true,"23":true,"33":true,"39":true,"41":true,"44":true,"45":true,"48":true,"52":true,"53":true,"59":true,"66":true,"69":true,"70":true,"90":true,"96":true,"97":true,"98":true,"99":true,"100":true,"101":true,"103":true,"104":true,"107":true,"108":true,"110":true,"111":true,"112":true,"115":true,"116":true,"122":true,"123":true,"130":true,"132":true,"133":true,"153":true,"154":true,"155":true,"158":true,"161":true,"163":true,"NaN":true},"prosperityIndex":61,"reputation":15,"road":{"1":true,"2":true,"3":true,"4":true,"5":true,"6":true,"7":true,"8":true,"9":true,"10":true,"11":true,"12":true,"13":true,"14":true,"15":true,"16":true,"17":true,"18":true,"19":true,"20":true,"21":true,"22":true,"23":true,"24":true,"25":true,"26":true,"27":true,"28":true,"29":true,"30":true},"unlocks":{"0":true,"1":true,"2":true,"3":true,"4":true,"7":true},"xClues":{"1":false,"2":false,"3":false,"4":false,"5":false,"6":false,"7":false,"8":false,"9":false}},"achievement-PT":{"awarded":true,"count":1,"lost":false,"manual_awarded":true},"achievement-PHSE":{"awarded":true,"count":1,"lost":false,"manual_awarded":true},"achievement-PBB":{"awarded":true,"count":1,"lost":false,"manual_awarded":true},"achievement-GAT4":{"awarded":true,"count":1,"lost":false},"achievement-GAT5":{"awarded":true,"count":1,"lost":false},"achievement-PSR":{"awarded":true,"count":1,"lost":false,"manual_awarded":true},"achievement-PWS":{"awarded":false,"count":0,"lost":false,"manual_awarded":false},"achievement-GCRM":{"awarded":true,"count":1,"lost":false},"achievement-PTPS":{"awarded":false,"count":0,"lost":false,"manual_awarded":false},"achievement-PAMT":{"awarded":false,"count":0,"lost":false,"manual_awarded":false},"achievement-PDC":{"awarded":true,"count":1,"lost":false,"manual_awarded":true},"achievement-GTTP":{"awarded":true,"count":1,"lost":false},"achievement-GKIP":{"awarded":true,"count":4,"lost":false},"achievement-PC":{"awarded":true,"count":1,"lost":false},"achievement-GKIP2":{"awarded":true,"count":1,"lost":false},"achievement-GKIP3":{"awarded":true,"count":1,"lost":false},"achievement-GKIP4":{"awarded":true,"count":1,"lost":false},"achievement-PGD":{"awarded":true,"count":1,"lost":false},"achievement-PDE":{"awarded":true,"count":1,"lost":false},"achievement-PHP":{"awarded":true,"count":1,"lost":false},"achievement-PAD":{"awarded":true,"count":1,"lost":false},"achievement-GPA":{"awarded":true,"count":2,"lost":false},"achievement-GPA2":{"awarded":true,"count":1,"lost":false},"achievement-GST":{"awarded":true,"count":1,"lost":false},"scenario-gh-1":{"state":"complete","treasures":["7"]},"scenario-gh-2":{"state":"complete"},"scenario-gh-3":{"state":"complete","treasures":["65"]},"scenario-gh-4":{"state":"complete","treasures":["38","46"]},"scenario-gh-5":{"state":"complete","treasures":["4","28"]},"scenario-gh-6":{"state":"complete","treasures":["50"]},"scenario-gh-7":{"state":"complete"},"scenario-gh-8":{"state":"complete","treasures":["51"]},"scenario-gh-9":{"state":"blocked"},"scenario-gh-10":{"state":"complete","treasures":["11"]},"scenario-gh-13":{"choice":15,"state":"complete","treasures":["10"]},"scenario-gh-14":{"state":"complete","treasures":["26"]},"scenario-gh-15":{"state":"complete"},"scenario-gh-16":{"state":"complete","treasures":["1"]},"scenario-gh-17":{"state":"complete","treasures":["71"]},"scenario-gh-18":{"state":"complete","treasures":["63"]},"scenario-gh-19":{"state":"complete","treasures":["17"]},"scenario-gh-20":{"state":"complete"},"scenario-gh-21":{"state":"complete","treasures":["15"]},"scenario-gh-22":{"state":"complete","treasures":["21"]},"scenario-gh-23":{"state":"complete","treasures":["39","72"]},"scenario-gh-24":{"state":"complete","treasures":["70"]},"scenario-gh-25":{"promptChoice":"dragonChoice1","state":"complete","treasures":["58"]},"scenario-gh-26":{"state":"complete","treasures":["66"]},"scenario-gh-27":{"state":"complete"},"scenario-gh-28":{"state":"complete","treasures":["32"]},"scenario-gh-29":{"state":"complete","treasures":["41"]},"scenario-gh-30":{"state":"complete"},"scenario-gh-31":{"state":"complete","treasures":["69"]},"scenario-gh-32":{"state":"complete"},"scenario-gh-33":{"promptChoice":"dragonChoice1","state":"complete"},"scenario-gh-34":{"state":"blocked","treasures":["23"]},"scenario-gh-35":{"state":"blocked"},"scenario-gh-36":{"state":"blocked"},"scenario-gh-37":{"state":"complete","treasures":["49"]},"scenario-gh-38":{"state":"complete","treasures":["29"]},"scenario-gh-39":{"state":"complete","treasures":["73"]},"scenario-gh-40":{"state":"complete","treasures":["47"]},"scenario-gh-41":{"state":"complete","treasures":["24"]},"scenario-gh-42":{"state":"blocked"},"scenario-gh-43":{"state":"complete","treasures":["35"]},"scenario-gh-44":{"state":"complete"},"scenario-gh-46":{"state":"complete","treasures":["48"]},"scenario-gh-47":{"state":"complete","treasures":["18","57"]},"scenario-gh-48":{"state":"complete","treasures":["64"]},"scenario-gh-51":{"state":"complete","treasures":["56"]},"scenario-gh-52":{"state":"complete"},"scenario-gh-53":{"state":"complete"},"scenario-gh-54":{"state":"complete"},"scenario-gh-57":{"state":"complete","treasures":["3","22"]},"scenario-gh-58":{"state":"complete"},"scenario-gh-61":{"state":"complete"},"scenario-gh-62":{"state":"complete","treasures":["59"]},"scenario-gh-63":{"state":"complete","treasures":["12"]},"scenario-gh-64":{"state":"complete","treasures":["9"]},"scenario-gh-65":{"state":"complete"},"scenario-gh-66":{"state":"complete","treasures":["16","36"]},"scenario-gh-67":{"state":"complete","treasures":["14"]},"scenario-gh-68":{"state":"complete","treasures":["33"]},"scenario-gh-69":{"state":"complete"},"scenario-gh-70":{"state":"complete","treasures":["6"]},"scenario-gh-71":{"state":"complete"},"scenario-gh-72":{"state":"complete"},"scenario-gh-73":{"state":"complete"},"scenario-gh-74":{"state":"complete","treasures":["20"]},"scenario-gh-76":{"state":"complete","treasures":["75"]},"scenario-gh-77":{"state":"complete"},"scenario-gh-78":{"state":"complete"},"scenario-gh-81":{"state":"complete","treasures":["68"]},"scenario-gh-82":{"promptChoice":2,"state":"complete","treasures":["62"]},"scenario-gh-83":{"state":"complete"},"scenario-gh-84":{"state":"complete","treasures":["42"]},"scenario-gh-94":{"state":"complete"},"scenario-gh-95":{"state":"complete"},"scenario-gh-11":{"state":"hidden","treasures":["5"]},"scenario-fc-96":{"state":"complete","treasures":["91"]},"scenario-gh-89":{"state":"complete","treasures":["13","43","27"]},"scenario-gh-88":{"state":"hidden"},"scenario-gh-87":{"state":"hidden"},"scenario-gh-86":{"state":"hidden"},"scenario-gh-93":{"state":"hidden"},"scenario-gh-91":{"state":"complete"},"scenario-gh-92":{"state":"incomplete"},"scenario-fc-97":{"state":"complete"},"scenario-fc-98":{"choice":"102,103","promptChoice":1,"state":"complete","treasures":["79"]},"scenario-fc-99":{"choice":"104,105","promptChoice":2,"state":"complete","treasures":["95"]},"scenario-fc-100":{"promptChoice":1,"state":"complete","treasures":["76","85"]},"scenario-fc-101":{"state":"complete","treasures":["93"]},"scenario-fc-102":{"state":"complete","treasures":["77","86"]},"scenario-fc-103":{"state":"complete","treasures":["81"]},"scenario-fc-104":{"state":"complete","treasures":["87"]},"scenario-fc-105":{"state":"complete","treasures":["83","88"]},"scenario-fc-106":{"state":"hidden"},"scenario-fc-107":{"state":"hidden"},"scenario-fc-108":{"promptChoice":3,"state":"complete"},"scenario-fc-109":{"state":"complete","treasures":["80","94"]},"scenario-fc-110":{"choice":114,"state":"complete","treasures":["84"]},"scenario-fc-111":{"promptChoice":1,"state":"complete","treasures":["82"]},"scenario-fc-114":{"state":"complete"},"scenario-fc-113":{"state":"complete"},"scenario-fc-115":{"state":"complete","treasures":["96"]},"scenario-gh-90":{"state":"incomplete"},"scenario-gh-80":{"state":"incomplete"},"scenario-gh-59":{"state":"complete"},"scenario-gh-60":{"state":"incomplete"},"scenario-gh-55":{"state":"incomplete"},"scenario-jotl-1":{"state":"incomplete"},"sheet-jotl":{"archivedCharacters":{},"characterUnlocks":{"RG":true,"DM":true,"HT":true,"VW":true},"characters":{},"city":{"1":true,"2":true,"3":true,"4":true,"5":true,"6":true,"7":true,"8":true,"9":true,"10":true,"11":true,"12":true,"13":true,"14":true,"15":true,"16":true,"17":true,"18":true,"19":true,"20":true,"21":true,"22":true},"itemDesigns":{},"prosperityIndex":1,"road":{},"unlocks":{},"xClues":{}}}');

        // check GH scenarios
        for (let id = 1; id <= 95; id++) {
            let data = expectedData['scenario-gh-' + id];
            utilities.checkNodeState(id, data ? data.state : 'hidden');
        }

        // check FC scenarios
        const expectedFcData = JSON.parse('{"scenario-fc-96":{"state":"complete"},"scenario-fc-97":{"state":"complete"},"scenario-fc-98":{"state":"complete"},"scenario-fc-99":{"state":"complete"},"scenario-fc-100":{"state":"complete"},"scenario-fc-101":{"state":"complete"},"scenario-fc-102":{"state":"complete"},"scenario-fc-103":{"state":"complete"},"scenario-fc-104":{"state":"complete"},"scenario-fc-105":{"state":"complete"},"scenario-fc-106":{"state":"hidden"},"scenario-fc-107":{"state":"hidden"},"scenario-fc-108":{"state":"complete"},"scenario-fc-109":{"state":"complete"},"scenario-fc-110":{"state":"complete"},"scenario-fc-111":{"state":"complete"},"scenario-fc-114":{"state":"complete"},"scenario-fc-113":{"state":"complete"},"scenario-fc-115":{"state":"complete"}}');
        utilities.switchGame('fc');
        for (let id = 96; id <= 115; id++) {
            let data = expectedFcData['scenario-fc-' + id];
            utilities.checkNodeState(id, data ? data.state : 'hidden');
        }
    });

    it('It bootstraps version/hash for old-format scenario data without corrupting it', () => {
        utilities.visitShared('/tracker#/shared/1/local/N4Rohg5gwgSgRALlGAzgbTgcVgWTgXQF8AacCAQRgBVFl0tK5iGomH5nNzXPHef2bLgK4cWQvuN5jhEmdzkSRk2dKWL+BEuAAKAMQDKtcAHcQARlIBjAPaWQAGxAAGbWB0ApHcbBn7t+ydXUncAEQAhHz9rO1Igt0wqHD0oixjAlzcdclCAUVT-WMdMkMSdfKRTNJAAuJLdA1ZK32ra4uDwRJgAOQL0uo6wWWbomqL40sYRlxjnOvME8hppwoBWAdIAWzB69yp4Ff72rKoANSbkUbaJ3SpQi6rCjMH9B5angazyAEk+seeElRcqE-tddjoqAZTqDxuCzstLq1YS87gjHkcbnsqGj3hjwTByDCASFsnciZ9JlQAEzk46lM4pQ7-CmdADqkSZYMGmFyAHk3lcbABmFlDPlQGmc5EJcVC2mYnm8zDy3ZcKhyqXE25UXqa0WJUKEvV0kAoAAWoCsZrAwDgzkQaTg5gdljgksdGsdABYXcxVr64AA2AMAdgDAA4AwBOAPme0IR3mZ0J13md2pz2pn0p5jmf05p3BgvmMMpkhwKwASwALgBPWhOgPp5iZ5jZx35x1Fx2lx2Rgsx4vxxPJxPNp2tp3t1Od1Pd1O91P9xODx1U4euqmjzfjqmTqnT5hU2dH+dHxdH5eb1euoUblujuZwIXup9Cz1v9tvztv7tv3tvsub6rk+XrDqBj5tq+bYfm2X5tj+bZ-m2AFtkBbYgX64F+pBcCrNBeGwXh8F4YheHIXhqF4eheGYUG2FBrhgYEYGRGBiRgZkYGFGBlRgY0YGdEhgxIa4SGBEhkRIYkSGZEhhRIZUSGNEhnR4YMeGuHhgR4ZEeGJHhmR4YUeGVHhjR4Z0VG4HaAAJsxcwgJWtm2tufoBkKN5tm5cBelefrjqsXlBmecDCaGYkSVJMlyQpSkqWpGlaTpekGUZJlmRZVn3nAUa4VGBFRkRUYkVGZFRhRUZUVGNFRsFcYMXGuFxgRcZEXGJFxmRcYUXGVFxjRcZ0UmOVJs1aaxuY7XmJ1eYOk+Sa9SW825uYg3mMN64rU6W7bWm45pu1B57ceJ29VS-VUoNVLDXesZCs1L73ZOU2dUK3VCr1Qr9UKg2eXtYEA81XqtV67Vep1XrdV6vVev1fkA8NqyNaszX4Xtqwvash5OqsJ6471qwXrj-m4-VgaNYGPnmMxe2sbG7Hbd0YC6hY2gAA6VlTpAAE55swPM2GAtkNj546Tjj+OhcTpP1aN1MHS9ONzcWoXLcWpMbU2OW7QWVK7vuOOnXroUXU2pM3R5OUPdtT0Jm+RFCiR722xR322zR-3222DFerhIPbWDgckVDgcUXDgc0V6dHI9tqNxwRmNxyReNxxRRNxzRQXbRTOdMSxbEcVxPF8QJakpfN2gAK62qNTYeQGks59tMuVycKqOdsbMkgAEgYFSIh87RbDsCwkuEHKD3inej4sVDZlPzImkMSz5ovXJZAYBzr8iI-d7orJGNMjm2I5QR79yuAdycOhH4iJ82GfMwgF3LzkDgOJmA-T8z+C9wd3vMenRsTeGNAqAA0t8UBO8vSih0AKJEWohiQJ0JKHeSDMAoI1Og-UKCF7oiXpiHQmAQRgL-gPAhG9e7QModKEkORr6lGyDCKk+pshoNoRggwn9EEshQBAM0ABaZMoAUDVhqKQasGAwxEFIPwoRHCxE1G0PIwR2DTTiKsJIjAnEtByIEYI-BSitEgCkc+SMSE9GmgMWvDREjTEYB9JeKxqiiyiM0dovC9pZHWKEaWdxyj9FCP7AEkxZj44+NUYOAJAAjFRBi4zGGMZ4pMLiEnqKtPzOxYSMCJMiQkoxHiHFumDPkoRKtQnxPKW47JKS0nlP8bU4pol6nCJCU0sx9MynCOiR03JMiqmCK2pUYxgzdahJSf6bp+sklFLMbtaZ6jknFP+swcSrTjojLmdI7xYzbHsysHAWyPNIA2AAHZQDNDYSsVgACmzo5HbOohsmpyzOmlLGY00ZQShntLeRgJ60zen-N8s6bpd0tmBN8WokRfSgwxnBYozRgz3zGAOUck5EBzmXOuXch52SUWFJADEzxe5Wku0hXEn5n1ZnEpRV8p50cmDR3BX8p5ltwXAqeZJVpgNIU5N8gMn5ftaUCuOt0gOlLBlB35Z4l2EqiVWGla8xlkYJUMvsWYtabAM4SrZZqnRPpunx1lcU1YHyfno35YMpO1rLWKptRqgVcojw0mNfqpVPyqaisGbTU14SEW+qWU8ia3TGb+owIGr1tjvnQu4qKlJwYWwWrjU6lJRrfUerlXKMNXKoWqPChGoMrSWl2uhesstBbg35oMdJBNxStrdPkvWsxskS1OsGcpH1PzNItp0WqwZ2k0VWFYXC2m3TdLduhfpPtvk3WDJKlOqJMbkU-NSZCs0nipkqIAGZWEERVWdeVWmWVnVNNgQdzwnv1WaQdGrb09pVSAB90Kiq0pfVE2FsaolIqcru-dVUl17oPe0q0TpnCsLakwEABz7AgtUi44DdVjBgY6sQLq0GDmjpBWVRD+6GrDrg9ypNcBDJ4eEc4L9Ty32ROAy1Wdik2DGXI1BotvbaP4ecIqzxpkWPOBXQa0jLrSMDrkXR5wT6P3ifvf+ij7SDkigJWJzjeaBXqTYIujjwjEmVEyTNR5gmZ1abGoRgzan53Ke0w6yzSZq2etNHRipcLD3dOsrSysg74wBI85a1TvqvN2J89C1OkKguqPXGguAJyzm2RsJsAA+jWW5CXqw81uagKuaWVqBbGc4bBUWwAxbi4l6syX4upfSygTLtzstKLCwY9cC8CtFYS0llLaWMtZe9jln56417Ndi610r7XKvVdq+I+rCiJMNmi4NkrZWKudZq91uruX-EDeK218rHWqtdefqt3rzgQkbaGwtnbY2VsTdy9Ek782RtLfG3+3rOnbSzc28N7bo29uOQO9CrcIjbtbcW7t5b+2rvPci290792QePcm0M89SBAcfeBxdsHT2-szRm4VubQPzvfYM-Drc-Wod3c+w9y7GPws02xy1snqOCc9cx+t0neOvug5++DzHx3Wco-xxzwnhBCBAA/story');

        cy.window().then((window) => {
            // Sanity check: genuinely old-format data, no version/hash yet.
            expect(window.app.campaignData['scenario-gh-1'].version).to.be.undefined;
            expect(window.app.campaignData['scenario-gh-1'].hash).to.be.undefined;

            const firstPass = window.app.storySyncer.getStoryData();

            // Bootstrapped to version 1 without corrupting id/game/content.
            expect(firstPass['scenario-gh-1'].version).to.equal(1);
            expect(firstPass['scenario-gh-1'].hash).to.be.a('string');
            expect(firstPass['scenario-gh-1'].state).to.equal('complete');
            expect(firstPass['scenario-gh-1'].treasures).to.deep.equal(['7']);

            // The bootstrap is persisted into the live campaign data, without leaking recovered id/game.
            expect(window.app.campaignData['scenario-gh-1'].version).to.equal(1);
            expect(window.app.campaignData['scenario-gh-1']).not.to.have.any.keys('id', 'game');

            // Calling it again with no real change must not bump the version (idempotent).
            const secondPass = window.app.storySyncer.getStoryData();
            expect(secondPass['scenario-gh-1'].version).to.equal(1);
        });

        // A real edit afterward correctly bumps the version again.
        utilities.incompleteScenario(1);

        cy.window().then((window) => {
            const thirdPass = window.app.storySyncer.getStoryData();
            expect(thirdPass['scenario-gh-1'].version).to.equal(2);
            expect(thirdPass['scenario-gh-1'].state).to.equal('incomplete');
        });
    });

    it('describes conflicted keys with human-readable labels for the sync-conflict toast', () => {
        cy.visit('/tracker');

        cy.window().then((window) => {
            const describe = (key) => window.app.storyRepository.describeConflictedKey(key);

            expect(describe('sheet')).to.equal('the Party Sheet');
            expect(describe('sheet-fh')).to.equal('the Party Sheet');
            expect(describe('campaign-gh')).to.equal('the Campaign Sheet');
            expect(describe('scenario-gh-13')).to.equal('Scenario #13');
            expect(describe('achievement-PFS')).to.equal('First Steps');
            expect(describe('achievement-UNKNOWN')).to.equal('Achievement UNKNOWN');
            expect(describe('building-fh-A')).to.equal('Building #A');
            expect(describe('overlay-fh-A')).to.equal('Overlay #A');
            expect(describe('something-unknown')).to.equal('a resource');

            // Uses the character's own stored name when present.
            window.app.campaignData['character-abc'] = {name: 'Alice the Brute'};
            expect(describe('character-abc')).to.equal('Alice the Brute');

            // Falls back to a generic label when no name is stored yet.
            expect(describe('character-missing')).to.equal('a character');
        });
    });

    it('shows a specific toast when the server reports a sync conflict', () => {
        const story = {id: 1, name: 'Synced', data: {}, expires_at: '2099-01-01', conflicted_keys: ['scenario-gh-1', 'scenario-gh-2']};
        cy.intercept('PUT', '**/stories/1', (req) => req.reply(story));

        // Seed a cloud campaign (not shared, so nothing is fetched at boot) and reload into it.
        cy.visit('/tracker');
        cy.window().then((win) => {
            win.localStorage.setItem('campaignId', JSON.stringify('_1'));
            win.localStorage.setItem('stories', JSON.stringify([{id: 1, name: 'Synced', data: {}, expires_at: '2099-01-01'}]));
        });
        cy.reload();

        utilities.completeScenario(1);

        cy.get('.toast').should('be.visible')
            .and('contain.text', 'their change was kept: Scenario #1, Scenario #2');
    });

    it('It renders JOTL scenarios correctly', () => {
        utilities.visitShared('/tracker#/shared/1/local/N4Rozg5gFgtAjAIgFyjAFxASwL4BpwBmAxjAJwBsyqGO+YUwCAhgE5FSYBuApgCYDCUVkyJpuLMFTwJ2w0eICqAOwA2AeyIBrSSgQAhAErIQcXAn4AJY6YQBlAOrWzAFQCSTu-w8BZZx4AiRkgmeCCywNJEmGgAnlQIiME2AEweAMweACweAKwelElmAOweABwepB5wAAxViSZmcKmFCRktcNntee0FDQkl7eXtlS3JtaP1Kc19yW0znTPdM70pAzNDMyN9aeMh+Ji8EfgADpg2LGpMvPGTZtM2czYLNks2K8VlFVW7NnC3CfdGo9Gs9Gq9Gu9+lUNr8tikfnd-slAQhZh5kqDUeDUZDkmsUjC7nCzDtrKEAK5HBAAD34KnJ3B0jHq1TuxlZCDmHIWHKWHN6HLWHI2HK21WwoTAACs1GgVPAqOAMERpPRuNw0DAZXL4qx2Fw+II5GIJFIzLIWCITcp1FomQgDABxALeDwWPwtABqjiSoXCkWicV0SPSWVy+Q8+LMhIQxISCIS-yaVWBCUxcGxcEhcCjCRjcDjY3RSPuoQOzMxyRjyTjaX+aVTaVeoVO50u1xQFKptPpjKkku18ua1DCA9l8raI5VdEHME6U7Hcpg3QXM-HMAKq-As4GI4ARov5UMt9L1yMT7Oaor0KO10u-tflYf4MOlSAD3f5XBJ2-p9v1wWj63v+94rr+z5ZkBf6nveu7gZ+MBFigb60CBQ6vje0GzhiUHPskiQXuuaLITeqEwUOYGkRKQA');
        let expectedData = JSON.parse('{"scenario-jotl-1":{"state":"complete"},"scenario-jotl-2":{"state":"complete"},"scenario-jotl-3":{"state":"complete"},"scenario-jotl-4":{"state":"complete"},"scenario-jotl-5":{"state":"complete"},"scenario-jotl-6":{"state":"complete"},"scenario-jotl-7":{"state":"blocked"},"scenario-jotl-8":{"state":"complete"},"scenario-jotl-9":{"state":"complete"},"scenario-jotl-10":{"state":"complete"},"scenario-jotl-11":{"state":"complete"},"scenario-jotl-12":{"state":"blocked"},"scenario-jotl-13":{"state":"complete"},"scenario-jotl-19":{"state":"complete"},"scenario-jotl-15":{"state":"complete"},"scenario-jotl-16":{"state":"complete"},"scenario-jotl-17":{"state":"complete"},"scenario-jotl-20":{"state":"incomplete"},"scenario-jotl-22":{"state":"complete"},"scenario-jotl-24":{"state":"complete"},"scenario-jotl-21":{"state":"complete"},"scenario-jotl-23":{"state":"incomplete"},"scenario-jotl-25":{"state":"incomplete"}}');

        utilities.switchGame('jotl');

        // check JOTL scenarios
        for (let id = 1; id <= 25; id++) {
            let data = expectedData['scenario-jotl-' + id];
            utilities.checkNodeState(id, data ? data.state : 'hidden');
        }
    });

    it('unlocks scenarios from treasures', () => {
        utilities.visitShared('/tracker#/shared/1/local/N4Rozg5gFgtAjAIgFyjAFxAYwL4BpzQwBMADEcqhgJZ4GykDMF41tk9JALM+iDfu2IkArD1YDCpAGxi+bSSQDss-uABmmGAE4ZKFnPwBDCAGEASs0NgA2ggDi5gLIIAurUMOzzvYYDuIOHxMAHtAkAAbEBJ3AAUAMQBlS38wkLDI6Il6WRwsmCY9XgAjeVhuQoxcuhhRCqxSmF1KeqMYgCkY5ICg0PwM2IARACEu1N6IqIaADhz3OwAVRzjRnvTJvOU6qsE4AtBMKDhhAUqGuHLm7cIj2aMFmIBRFaxx-rzSW+q4EhUzrV+8nAmvpVDsZlsGkRwc1QZI9vorvRgbxETBOPCUXMAILzZ5pPpRfAAW0M6xAhhi8wsPhSqwJmXJ8RMeNeZMERHIEKMECxZlxPhs9l5CFwQuZbjuwpphJeJAJcAaDEQXOqDFqlAQACcAKYARwArlQdQATBCK5FoLV6w0ms2S5nSsZrBmCBibS6K6EIxX-OqqClmLEs50NTgXEGhr28f12ADqI0ddImDIp8zTwfpofdEcB2d4UDYalgPz9hdgyphZaEFZz6g4nMrAiLQgx4jrQnD0arpHVtbAzekAPAACtgmhwvAh2BMGBJ6WBDOahaDOBF8I823p7PhFHN2vfY3V7OpCXD1vGjWuwvjw2+4upK2V+epJ298flzRsEA/story');
        utilities.isNodeHidden(17);

        // Unlock treasure
        utilities.openScenario(37);
        cy.get('#treasure-49').click();
        utilities.closeModel();

        utilities.isNodeIncomplete(17);
    });

    it('is shows boss icon', () => {
        utilities.visitShared('/tracker#/shared/1/local/N4Rozg5gFgtAjAIgFzAQJwIYDsAmB7AWwH0BLAFwFNiy0KMwBXW5EABgBpwyQBjAX04YACgDEAyslAYA7iDiceeeSAA2bAeGgwATJPTZ8xclSI06jZkjacw3fja0BmPZlyFSlarXpMKLDlwgJBqQsAAsLgbuxl7mvv423MEOsNqsuij6bkaept4WflYBtkEhWmnOma6GHiZmPpbWgcmaqawRVVE5dfnxRYmlKTqsAKyR2bWxDYVNJS2hwwBs4zUxeXGNxUllbQDsK9G59QUJzSEAZjwwAJzLnRNrx32z24IQAMIASpIg9ADaCAA4l8ALIIAC6GgwwM+YJQv1kykUyjUrD4fCAA/story');

        utilities.openScenario(2);
        cy.get('.mdc-dialog.mdc-dialog--open .mdc-dialog__title img.boss').should('be.visible');
    });

    it('manual requirements', () => {
        utilities.visitShared('/tracker#/shared/1/local/N4RozgZgFgtADAIgFzAQJwIYDsAmB7AWwH0BLAFwFNiy0KMwBXW5EOAGnDJAGMBfDyLACMyUAAduAFjbps+YuSpEadRsySsBXPgOgwATHBEpZuQqUrVa9JhRbtOIEv3B7D+0afkWlKm+s1HZ11YQwBmT0wzBUtlazU7DQcwLmDXULhJSLlzRStVW3stJxdBAzgAVmzon3z-RMCUkpDygDZq7zy4goDk1NK3DtzYvwSixwAjAdgIkyjOkfjCpOKdBDwANwo0ABsMAE8YPQB1TzFaMAosMhYhaZgslB4oBFa2AHY2AA4EDgkhGTzYa+Ja9Vb3dpzHIxEE9Bp9ZrpGDvIYwupjFaOHRIn5QmpdUbLRr9DgYADCFIAyqIQBgAO4gAE8PD6Dg7Vj3ISzVBAtHderjJppMpCR486G1fkY4k8FzkqkeJ70xkcbh4JnsuBysmU6lKhlMtUajktfSK8X4xZwwXae5hbleYHool9dAUACODBItBwCF4vCAA/story/fh');

        utilities.isNodeRequired(33);
        utilities.isNodeHidden(42);

        utilities.openScenario(33);
        cy.get('#complete').should(($radio) => {
            expect($radio).attr('disabled', 'disabled');
        });

        // Unlock and complete scenario.
        cy.get('#scenario-content label').contains('Incomplete').click();
        utilities.completeScenario(33);

        // Next scenario should be available.
        utilities.isNodeRequired(42);
    });

    it('It shows the official FAQ of an unlocked scenario', () => {
        // Given scenario 1 is complete, so scenario 2 is unlocked
        cy.visit('/tracker');
        utilities.completeScenario(1);

        // When scenario 2 is opened
        utilities.openScenario(2);

        // Then its FAQ is collapsed, and expands on click to help while playing
        cy.get('#scenario-content').contains('Boss Special 1: if the boss moves').should('not.be.visible');
        cy.get('#scenario-content').contains('summary', 'FAQ').click();
        cy.get('#scenario-content').contains('Boss Special 1: if the boss moves to a door that is already open and the door hex is occupied').should('be.visible');
    });

    it('It has no Crypt region on Gloomhaven scenario 53', () => {
        cy.visit('/tracker/#/story');

        utilities.scenarios().then((scenarios) => {
            expect(scenarios.firstWhere('id', 53).region_ids).to.have.length(0);
            expect(scenarios.firstWhere('id', 4).region_ids).to.include(7);
        });
    });

    // Switching game keeps the app, and the repositories it built, alive
    it('It applies no Forgotten Circles unlock to Frosthaven scenario 113 after switching from Gloomhaven', () => {
        // Given a Gloomhaven session that completed a scenario, with Frosthaven side scenarios 110 (needs the rope) and 113 unlocked
        utilities.enableGame('fh');
        addCampaignData({'scenario-fh-110': {state: 'incomplete'}, 'scenario-fh-113': {state: 'incomplete'}});
        cy.visit('/tracker/#/story');
        utilities.completeScenario(1);
        cy.get('.mdc-dialog--open').should('not.exist');
        cy.window().then((win) => cy.spy(win.app.$bus, '$emit').as('emit'));

        // When switching to Frosthaven without a reload and completing scenario 113
        utilities.switchGame('fh', false);
        utilities.completeScenario(113);

        // Then it's complete, without an error or a lookup of the rope as an achievement
        utilities.isNodeComplete(113);
        cy.get('@emit').should('not.have.been.calledWith', 'toast', 'Something went wrong, please refresh and try again.');
    });

    it('It takes the piece of the artifact back when Forgotten Circles scenario 107 is undone', () => {
        // Given 100 and 106 gave two pieces, and treasure 90 completed 107 with the third (section 75), revealing 112
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        addCampaignData({
            'scenario-fc-96': {state: 'complete'},
            'scenario-fc-97': {state: 'complete'},
            'scenario-fc-100': {state: 'complete', promptChoice: 2, choice: '106,107'},
            'scenario-fc-106': {state: 'incomplete'},
            'scenario-fc-107': {state: 'incomplete'},
            'achievement-GKIP': {awarded: true, count: 2, lost: false},
            'achievement-GKIP2': {awarded: true, count: 1, lost: false},
            'achievement-GPOA': {awarded: true, count: 1, lost: false},
        });
        cy.visit('/tracker/#/story');
        utilities.openScenario(106);
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('label').contains('Found more pieces').click();
        cy.get('.mdc-dialog--open button').contains('Choose').click();
        utilities.closeModel();
        utilities.completeScenario(107);
        utilities.openScenario(107);
        cy.get('#treasure-90').click({force: true});
        cy.get('#treasure-78').click({force: true});
        utilities.closeModel();
        utilities.isNodeIncomplete(112);

        // When 107 is undone
        utilities.incompleteScenario(107);

        // Then its piece is gone with treasure 90, the other treasure stays, and 112 is hidden, also after a normal completion
        cy.window().its('app').should((app) => {
            expect(app.achievements.firstWhere('id', 'GPOA').count).eq(2);
            expect(app.scenarios.firstWhere('id', 107).unlockedTreasures).deep.eq([78]);
        });
        utilities.isNodeHidden(112);
        utilities.completeScenario(107);
        utilities.isNodeHidden(112);
    });

    it('It removes a scenario tooltip when the storyline is left', () => {
        // Given the tooltip of scenario 1 shows
        cy.visit('/tracker');
        utilities.isNodeIncomplete(1);
        cy.get('body').trigger('mousemove');
        cy.get('#node1').trigger('mouseenter');
        cy.get('.tippy-content').should('have.text', '#1 Black Barrow');

        // When the storyline is left without moving the mouse, as the back button does
        cy.window().then(win => win.app.$router.push('/info'));

        // Then the tooltip is gone
        cy.location('hash').should('eq', '#/info');
        cy.get('.tippy-box').should('not.exist');
    });

    // Forgotten Circles scenarios 96 to 109 complete, so 110, 111 and 113 are unlocked; 98 and 99 lead to 102, 103, 104 and 105
    const fcChain = {
        'scenario-fc-96': {state: 'complete'},
        'scenario-fc-97': {state: 'complete'},
        'scenario-fc-98': {state: 'complete', choice: '102,103', promptChoice: 1},
        'scenario-fc-99': {state: 'complete', choice: '104,105', promptChoice: 2},
        'scenario-fc-101': {state: 'complete'},
        'scenario-fc-102': {state: 'complete'},
        'scenario-fc-104': {state: 'complete'},
        'scenario-fc-109': {state: 'complete'},
        'achievement-GKIP': {awarded: true, count: 2, lost: false},
        'achievement-GKIP2': {awarded: true, count: 1, lost: false},
    };
    const gpa = () => utilities.achievements().then((achievements) => achievements.firstWhere('id', 'GPA').count);

    it('It shows the Forgotten Circles 100 summary of the secret library for its second item set', () => {
        // Given 100 completed with the secret library's second item set
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        addCampaignData({
            ...fcChain,
            'scenario-fc-100': {state: 'complete', promptChoice: 3, choice: '106,107'},
        });
        cy.visit('/tracker/#/story');

        // When its summary is opened
        utilities.openScenario(100);
        cy.get('#scenario-content').contains('Summary').click();

        // Then it tells of the tomb
        cy.get('#scenario-content').contains('found the tomb');
    });
    const gpoa = () => utilities.achievements().then((achievements) => achievements.firstWhere('id', 'GPOA').count);

    it('It keeps Forgotten Circles scenario 114 while two "A Peril Averted" remain after an undo', () => {
        // Given 110 gave the first "A Peril Averted", 113 the second, revealing 114, and 111's escape the third
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        addCampaignData({
            ...fcChain,
            'scenario-fc-110': {state: 'complete'},
            'scenario-fc-111': {state: 'incomplete'},
            'scenario-fc-113': {state: 'incomplete'},
            'achievement-GPA': {awarded: true, count: 1, lost: false},
        });
        cy.visit('/tracker/#/story');
        utilities.completeScenario(113);
        utilities.openScenario(111);
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('label[for=escapeFromTheHusk2]').click();
        cy.get('.mdc-dialog--open button').contains('Choose').click();
        utilities.closeModel();
        gpa().should('eq', 3);

        // When 113 is undone
        utilities.incompleteScenario(113);

        // Then 114 stays with two left, and is hidden once one is left
        gpa().should('eq', 2);
        utilities.isNodeIncomplete(114);
        utilities.incompleteScenario(111);
        gpa().should('eq', 1);
        utilities.isNodeHidden(114);
    });

    it('It keeps Forgotten Circles scenario 114 in a campaign where only the second "A Peril Averted" revealed it', () => {
        // Given a campaign from before the fix: 113 holds 114, while 111 gave the third "A Peril Averted" without holding it
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        addCampaignData({
            ...fcChain,
            'scenario-fc-110': {state: 'complete'},
            'scenario-fc-111': {state: 'complete', promptChoice: 2},
            'scenario-fc-113': {state: 'complete', choice: 114},
            'scenario-fc-114': {state: 'incomplete'},
            'achievement-GPA': {awarded: true, count: 3, lost: false},
            'achievement-GPA2': {awarded: true, count: 1, lost: false},
            'achievement-GPA3': {awarded: true, count: 1, lost: false},
        });
        cy.visit('/tracker/#/story');
        utilities.isNodeIncomplete(114);

        // When 113 is undone
        utilities.incompleteScenario(113);

        // Then another completed scenario keeps 114 revealed
        gpa().should('eq', 2);
        utilities.isNodeIncomplete(114);
    });

    it('It neither completes a Forgotten Circles scenario nor drops treasure 90 when another treasure is ticked', () => {
        // Given two "A Peril Averted" and an incomplete 110, and an incomplete 107 with treasures 90 and 78 ticked
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        addCampaignData({
            ...fcChain,
            'scenario-fc-100': {state: 'complete', promptChoice: 2, choice: '106,107'},
            'scenario-fc-107': {state: 'incomplete', treasures: [90, 78]},
            'scenario-fc-110': {state: 'incomplete'},
            'achievement-GPA': {awarded: true, count: 2, lost: false},
            'achievement-GPA2': {awarded: true, count: 1, lost: false},
            'achievement-GPOA': {awarded: true, count: 2, lost: false},
            'achievement-GPOA2': {awarded: true, count: 1, lost: false},
        });
        cy.visit('/tracker/#/story');

        // When treasure 84 of 110 is ticked and treasure 78 of 107 is unticked
        utilities.openScenario(110);
        cy.get('button').contains('Show treasures').click();
        cy.get('#treasure-84').click({force: true});
        utilities.closeModel();
        // The modal keeps its treasures shown for the next scenario
        utilities.openScenario(107);
        cy.get('#treasure-78').click({force: true});
        utilities.closeModel();

        // Then 110 stays incomplete, and 107 keeps treasure 90 and its piece of the artifact
        cy.window().its('app').should((app) => {
            expect(app.scenarios.firstWhere('id', 110).state).eq('incomplete');
            expect(app.scenarios.firstWhere('id', 110).unlockedTreasures).deep.eq([84]);
            expect(app.scenarios.firstWhere('id', 107).unlockedTreasures).deep.eq([90]);
            expect(app.achievements.firstWhere('id', 'GPA').count).eq(2);
            expect(app.achievements.firstWhere('id', 'GPOA').count).eq(2);
        });
        utilities.isNodeHidden(114);
    });

    it('It unlocks only the item chosen at the end of Forgotten Circles scenario 100', () => {
        // Given Forgotten Circles scenario 100 is unlocked
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        addCampaignData({
            'scenario-fc-96': {state: 'complete'},
            'scenario-fc-97': {state: 'complete'},
            'scenario-fc-100': {state: 'incomplete'},
        });
        cy.visit('/tracker/#/story');
        const completeWith = (option) => {
            utilities.openScenario(100);
            cy.get('#scenario-content label').contains('Complete').click();
            cy.get('label').contains(option).click();
            cy.get('.mdc-dialog--open button').contains('Choose').click();
            utilities.closeModel();
        };

        // When all enemies are killed and the Curious Gear is chosen
        completeWith('All enemies are killed: “Curious Gear”');

        // Then only its design is unlocked
        const designs = (expected) => cy.window().its('app.campaignData.sheet.itemDesigns').should((designs) => {
            expect([59, 112, 125, 126].filter(id => designs[id])).deep.eq(expected);
        });
        designs([125]);

        // And after the secret library with the second set, both its items are unlocked and 106 and 107 are revealed
        utilities.incompleteScenario(100);
        completeWith('???: “Curious Gear” and “Remote Spider”');
        designs([125, 126]);
        utilities.isNodeRequired(106);
        gpoa().should('eq', 1);
    });

    describe('Conclusion decisions that unlock scenarios', () => {
        const complete = (game, ids) => Object.fromEntries(ids.map(id => [`scenario-${game}-${id}`, {state: 'complete'}]));

        // Per decision the completed scenarios (its own last), and per option the scenarios it reveals
        [
            {game: 'fh', completed: [0, 1, 2, 4], options: {1: [6, 7, 8], 2: [5, 7, 8]}},
            {game: 'fh', completed: [0, 1, 2, 4, 8, 16, 26, 36, 44], options: {1: [59], 2: [58]}},
            {game: 'fh', completed: [71, 72, 73, 74, 76], options: {1: [], 2: [77]}},
            {game: 'fc', completed: [96, 97, 98], options: {1: [102, 103], 2: [102], 3: [103]}},
            {game: 'fc', completed: [96, 97, 99], options: {1: [104], 2: [104, 105]}},
        ].forEach(({game, completed, options}) => {
            const id = completed.at(-1);

            it(`It reveals the scenarios of each option of ${game} ${id}, and hides them on a reset`, () => {
                // Given
                utilities.enableGame(game);
                utilities.switchGame(game);
                addCampaignData({
                    ...complete(game, completed),
                    ...(id === 44 && {'scenario-fh-4': {state: 'complete', choice: '6,7,8', promptChoice: 1}}),
                });
                cy.window().its('app.scenarios').should('exist');

                cy.window().then((win) => {
                    const {scenarioRepository, scenarioValidator} = win.app;
                    const choose = option => scenarioValidator.choiceService
                        .getPromptConfig(scenarioRepository.find(id)).callback(option);
                    const targets = [...new Set(Object.values(options).flat())];
                    const revealed = () => targets.filter(target => scenarioRepository.find(target).state !== 'hidden');

                    Object.entries(options).forEach(([option, expected]) => {
                        // When / Then
                        choose(Number(option));
                        expect(revealed(), `option ${option}`).to.have.members(expected);

                        choose(null);
                        expect(revealed(), 'reset').to.deep.equal([]);
                    });
                });
            });
        });
    });

    it('It offers the three sides of Forgotten Circles scenario 108', () => {
        // Given Forgotten Circles scenario 108 is unlocked
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        addCampaignData(fcChain);
        cy.visit('/tracker/#/story');

        // When it is completed
        utilities.openScenario(108);
        cy.get('#scenario-content label').contains('Complete').click();

        // Then the prompt lists its own three sides
        cy.get('.mdc-dialog--open input[name="choose"]').should('have.length', 3)
            .parents('.mdc-dialog--open').find('label').should((labels) => {
                expect([...labels].map(label => label.innerText.trim()).filter(Boolean))
                    .deep.eq(['A: Assist the Valraths', 'B: Assist the Humans', 'C: Fight both sides']);
            });

        // And fighting both sides gains "Angels of Death"
        cy.get('label').contains('C: Fight both sides').click();
        cy.get('.mdc-dialog--open button').contains('Choose').click();
        utilities.achievements().then((achievements) => expect(achievements.firstWhere('id', 'PAD').awarded).eq(true));
    });

    it('It gains the party achievements of Forgotten Circles treasures 91 and 95', () => {
        // Given Forgotten Circles scenarios 96 and 99 are complete
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        addCampaignData(fcChain);
        cy.visit('/tracker/#/story');

        // When treasure 91 of 96 and treasure 95 of 99 are looted
        utilities.openScenario(96);
        cy.get('#treasure-91').click({force: true});
        utilities.closeModel();
        utilities.openScenario(99);
        cy.get('#treasure-95').click({force: true});
        utilities.closeModel();

        // Then "Opportunists" and "A Strongbox" are gained
        utilities.achievements().then((achievements) => {
            expect(achievements.firstWhere('id', 'PO').awarded).eq(true);
            expect(achievements.firstWhere('id', 'PAS').awarded).eq(true);
        });
    });

    it('It starts every conclusion decision without a selected option', () => {
        // Given Forgotten Circles scenario 100, completed with its second option
        utilities.enableGame('fc');
        utilities.switchGame('fc');
        addCampaignData({
            'scenario-fc-96': {state: 'complete'},
            'scenario-fc-97': {state: 'complete'},
            'scenario-fc-100': {state: 'incomplete'},
            'achievement-GKIP': {awarded: true, count: 2, lost: false},
            'achievement-GKIP2': {awarded: true, count: 1, lost: false},
        });
        cy.visit('/tracker/#/story');
        utilities.openScenario(100);
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('label[for=shiftingGears2]').click();
        cy.get('.mdc-dialog--open button').contains('Choose').click();
        // The window links to the scenarios the option unlocked
        cy.get('.mdc-dialog--open footer').should('contain', '106').and('contain', '107');
        utilities.closeModel();

        // When scenario 106 is completed
        utilities.openScenario(106);
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('label[for=searchPiecesOfAnArtifact2]').should('be.visible');

        // Then nothing is selected yet
        cy.get('#searchPiecesOfAnArtifact2').should('not.be.checked');
        cy.get('.mdc-dialog--open button').contains('Choose').closest('button').should('be.disabled');

        // And a cancelled selection is gone when it is opened again
        cy.get('label[for=searchPiecesOfAnArtifact2]').click();
        cy.get('.mdc-dialog--open button').contains('Choose').closest('button').should('be.enabled');
        cy.get('.mdc-dialog--open button').contains('Cancel').click();
        cy.get('label[for=searchPiecesOfAnArtifact2]').should('not.be.visible');
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('label[for=searchPiecesOfAnArtifact2]').should('be.visible');
        cy.get('#searchPiecesOfAnArtifact2').should('not.be.checked');
        cy.get('.mdc-dialog--open button').contains('Choose').closest('button').should('be.disabled');
    });

    it('It starts the choice of a scenario to unlock without a selection', () => {
        // Given scenario 13, with a selection that was cancelled
        cy.visit('/tracker/#/story');
        cy.window().its('app.scenarios').should('exist');
        addCampaignData({
            ...Object.fromEntries([1, 2, 3, 8].map(id => [`scenario-gh-${id}`, {state: 'complete'}])),
            'scenario-gh-13': {state: 'incomplete'},
            'achievement-PFS': {awarded: true, count: 1, lost: false},
            'achievement-PJP': {awarded: true, count: 1, lost: false},
        });
        utilities.openScenario(13);
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('label[for=choose-scenario15]').click();
        cy.get('.mdc-dialog--open button').contains('Choose').closest('button').should('be.enabled');
        cy.get('.mdc-dialog--open button').contains('Cancel').click();
        cy.get('label[for=choose-scenario15]').should('not.be.visible');

        // When it is completed again
        cy.get('#scenario-content label').contains('Complete').click();
        cy.get('label[for=choose-scenario15]').should('be.visible');

        // Then nothing is selected
        cy.get('#choose-scenario15').should('not.be.checked');
        cy.get('.mdc-dialog--open button').contains('Choose').closest('button').should('be.disabled');

        // And another scenario can be chosen
        cy.get('label[for=choose-scenario17]').click();
        cy.get('.mdc-dialog--open button').contains('Choose').click();
        cy.window().its('app.campaignData').should(campaign => expect(campaign['scenario-gh-13'].choice).to.equal(17));
    });
});
