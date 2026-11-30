<?php
// Run inside the Moodle container by e2e-moodle/moodle.e2e.ts: puts a test question's text in place and clears the quiz's preview attempts, so each run starts clean.
// Usage: php /tmp/pycopad-prepare.php <question id>   (the text is read from /tmp/pycopad-question.html)
// For the local test Moodle only (docs/TESTING-MOODLE.md).
define('CLI_SCRIPT', true);
require('/var/www/html/config.php');
require_once($CFG->dirroot . '/mod/quiz/locallib.php');
global $DB;
$id = (int) $argv[1];
$DB->set_field('question', 'questiontext', file_get_contents('/tmp/pycopad-question.html'), ['id' => $id]);
$quiz = $DB->get_record('quiz', ['name' => 'PyNote quiz'], '*', MUST_EXIST);
quiz_delete_previews($quiz);
purge_all_caches();
echo "ready: question $id set, previews cleared\n";
