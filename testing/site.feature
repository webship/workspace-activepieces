Feature: The project's Activepieces
  As the administrator of the project's automations
  I want to sign in, build a flow that answers a call and see it run
  So that I know the platform works for its people

  Scenario: The administrator signs in through the form
    When I sign in to the automations platform through its form as "administrator"
    Then I should see "Automations"

  Scenario: A webhook flow answers a call, and its run is listed
    Given I am signed in to the automations platform as "administrator"
    When I create a flow named "First Echo"
    And I choose the "Catch Webhook" trigger of "Webhook"
    And I test the trigger with a call that has "value" "first"
    And I add the "Return Response" action of "Webhook" after step 1
    And I set the JSON body of the step to:
      """
      {"echo": "{{trigger['output']['queryParams']['value']}}"}
      """
    And I publish the flow
    Then a call to the flow's webhook with "value" "second" should answer "echo" "second"
    And the latest run of the flow "First Echo" should be "Succeeded"
