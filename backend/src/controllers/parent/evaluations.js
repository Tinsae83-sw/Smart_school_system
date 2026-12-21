const { prisma, logError, getParentId } = require('./shared');
const { averageOf } = require('../../utils/scores');

// ============================================
// 11. CHILD'S PEER EVALUATION RESULTS (READ-ONLY)
// ============================================

exports.getPeerEvaluationSummary = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      },
      include: {
        student: {
          include: {
            current_class: true,
            user: true
          }
        }
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get peer evaluations where the student was evaluated
    const peerEvaluations = await prisma.studentPeerEvaluation.findMany({
      where: {
        student_id: parseInt(childId)
      },
      include: {
        evaluator_student: {
          include: {
            user: true
          }
        }
      },
      orderBy: {
        submitted_at: 'desc'
      }
    });

    // Group by evaluation period (term/academic_year)
    const evaluationGroups = {};
    peerEvaluations.forEach(pe => {
      const key = `${pe.term}-${pe.academic_year}`;
      if (!evaluationGroups[key]) {
        evaluationGroups[key] = {
          evaluation_id: pe.evaluation_id,
          title: `${pe.term} Peer Evaluation`,
          term: pe.term,
          academic_year: pe.academic_year,
          due_date: pe.submitted_at,
          status: 'OPEN',
          released: true,
          questions: ['Teamwork', 'Participation', 'Collaboration', 'Respect'],
          results: []
        };
      }

      evaluationGroups[key].results.push({
        // Classmates were promised anonymity; the name must not leave the server.
        reviewer_name: pe.is_anonymous ? 'Anonymous' : pe.evaluator_student.user.full_name,
        is_anonymous: pe.is_anonymous,
        comments: pe.comments,
        score: (Number(pe.teamwork_score) + Number(pe.participation_score) + Number(pe.collaboration_score) + Number(pe.respect_score)) / 4
      });
    });

    res.json(Object.values(evaluationGroups).map(evaluation => ({
      ...evaluation,
      average_score: Number(averageOf(evaluation.results.map(result => result.score)).toFixed(1))
    })));
  } catch (error) {
    logError('Error in getPeerEvaluationSummary:', error);
    res.status(500).json({ error: 'Failed to fetch peer evaluation summary' });
  }
};

exports.getPeerEvaluationComments = async (req, res) => {
  try {
    const { childId, evaluationId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock comments
    const comments = [
      {
        evaluator_id: 1,
        anonymized_name: 'Peer 1',
        score: 9,
        comments: 'Strong leadership and clear communication.'
      },
      {
        evaluator_id: 3,
        anonymized_name: 'Peer 2',
        score: 9,
        comments: 'Very helpful in group tasks.'
      }
    ];

    res.json({ comments });
  } catch (error) {
    logError('Error in getPeerEvaluationComments:', error);
    res.status(500).json({ error: 'Failed to fetch peer evaluation comments' });
  }
};

exports.getPeerRating = async (req, res) => {
  try {
    const { childId, evaluationId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock rating data
    const rating = {
      average_score: 9.3,
      max_score: 10,
      total_evaluations: 3,
      rating_breakdown: {
        leadership: 9.5,
        communication: 9.0,
        teamwork: 9.5,
        participation: 9.0
      }
    };

    res.json({ rating });
  } catch (error) {
    logError('Error in getPeerRating:', error);
    res.status(500).json({ error: 'Failed to fetch peer rating' });
  }
};

exports.getPeerComparison = async (req, res) => {
  try {
    const { childId, evaluationId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock comparison data
    const comparison = {
      child_rating: 9.3,
      class_average: 8.5,
      difference: 0.8,
      percentile: 85,
      total_students: 40
    };

    res.json({ comparison });
  } catch (error) {
    logError('Error in getPeerComparison:', error);
    res.status(500).json({ error: 'Failed to fetch peer comparison' });
  }
};
